"""Security regression tests for FamilyGuard auth and tenant isolation.

SQLite is always exercised. Set TEST_POSTGRES_DATABASE_URL to also run the
same suite against a disposable PostgreSQL test database.
"""
import importlib
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Ensure the repository root is importable when pytest selects this nested file.
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(params=["sqlite", "postgresql"] if os.getenv("TEST_POSTGRES_DATABASE_URL") else ["sqlite"])
def api(request, monkeypatch, tmp_path):
    if request.param == "postgresql":
        monkeypatch.setenv("DATABASE_URL", os.environ["TEST_POSTGRES_DATABASE_URL"])
    else:
        monkeypatch.setenv("DATABASE_URL", "")
        monkeypatch.setenv("FAMILYGUARD_DB_PATH", str(tmp_path / "familyguard-test.sqlite3"))
    monkeypatch.delenv("RENDER_DISK_PATH", raising=False)
    import backend.main as main
    main = importlib.reload(main)
    with TestClient(main.app) as client:
        yield main, client


def register(client):
    email = f"{uuid.uuid4().hex}@gmail.com"
    response = client.post("/auth/register", json={"email": email, "password": "Correct-Horse-42!"})
    assert response.status_code == 200, response.text
    data = response.json()
    return email, data, {"Authorization": f"Bearer {data['idToken']}"}




def admin_auth():
    return ("familyguard-test-admin", "test-admin-password-at-least-16")


def submit_utr(client, headers, utr="123456789012"):
    return client.post("/payment/submit-utr", headers=headers, json={"utr": utr})


def test_upi_utr_end_to_end_manual_approval_activates_30_day_premium(api, monkeypatch):
    _, client = api
    monkeypatch.setenv("ADMIN_PANEL_USERNAME", admin_auth()[0])
    monkeypatch.setenv("ADMIN_PANEL_PASSWORD", admin_auth()[1])
    monkeypatch.setenv("ADMIN_UPI_ID", "familyguard-test@upi")
    _, user, user_headers = register(client)

    config = client.get("/payment/upi-config")
    assert config.status_code == 200
    assert config.json()["amount"] == 199900
    assert "am=1999.00" in config.json()["upiUri"]
    assert config.json()["currency"] == "INR"
    assert config.json()["mode"] == "manual_review"

    submitted = submit_utr(client, user_headers, "123456789012")
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "pending"
    assert "not active" in submitted.json()["message"].lower()
    pending_billing = client.get("/billing/status", headers=user_headers).json()
    assert pending_billing["plan"] != "premium"
    assert pending_billing["expiresAt"] is None

    duplicate = submit_utr(client, user_headers, "123456789012")
    assert duplicate.status_code == 409

    # A different account cannot use its bearer token as admin credentials.
    _, _, other_headers = register(client)
    blocked = client.post(
        f"/admin/api/payments/{submitted.json()['paymentId']}/approve",
        headers=other_headers,
        json={"note": "attempted self approval"},
    )
    assert blocked.status_code == 401

    pending = client.get("/admin/api/payments", auth=admin_auth())
    assert pending.status_code == 200
    payment = next(p for p in pending.json()["payments"] if p["id"] == submitted.json()["paymentId"])
    assert payment["amount_paise"] == 199900
    assert payment["status"] == "pending"

    approved = client.post(
        f"/admin/api/payments/{submitted.json()['paymentId']}/approve",
        auth=admin_auth(),
        json={"note": "Verified against bank statement"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["approved"] is True

    billing = client.get("/billing/status", headers=user_headers).json()
    assert billing["plan"] == "premium"
    assert billing["premium"] is True
    now = __import__("time").time()
    assert billing["expiresAt"] > now + 29 * 24 * 60 * 60
    # PostgreSQL service and GitHub runner clocks can differ slightly;
    # allow up to five minutes while preserving the 30-day lower-bound check.
    assert billing["expiresAt"] <= now + 30 * 24 * 60 * 60 + 300

    history = client.get("/payment/my-utr", headers=user_headers).json()["payments"]
    assert history[0]["status"] == "approved"
    assert history[0]["review_note"] == "Verified against bank statement"

    # A reviewed request is immutable: it cannot be approved a second time.
    repeated = client.post(
        f"/admin/api/payments/{submitted.json()['paymentId']}/approve",
        auth=admin_auth(),
        json={"note": "second approval"},
    )
    assert repeated.status_code == 409


def test_utr_rejection_reason_is_visible_and_does_not_activate_premium(api, monkeypatch):
    _, client = api
    monkeypatch.setenv("ADMIN_PANEL_USERNAME", admin_auth()[0])
    monkeypatch.setenv("ADMIN_PANEL_PASSWORD", admin_auth()[1])
    _, _, headers = register(client)
    submitted = submit_utr(client, headers, "987654321098")
    assert submitted.status_code == 200

    rejected = client.post(
        f"/admin/api/payments/{submitted.json()['paymentId']}/reject",
        auth=admin_auth(),
        json={"note": "UTR bank statement se match nahi hua"},
    )
    assert rejected.status_code == 200, rejected.text
    history = client.get("/payment/my-utr", headers=headers).json()["payments"]
    assert history[0]["status"] == "rejected"
    assert history[0]["review_note"] == "UTR bank statement se match nahi hua"
    billing = client.get("/billing/status", headers=headers).json()
    assert billing["plan"] != "premium"
    assert billing["expiresAt"] is None


def test_admin_payment_routes_require_configured_admin_credentials(api, monkeypatch):
    _, client = api
    monkeypatch.setenv("ADMIN_PANEL_USERNAME", admin_auth()[0])
    monkeypatch.setenv("ADMIN_PANEL_PASSWORD", admin_auth()[1])
    assert client.get("/admin/api/payments").status_code == 401
    assert client.get("/admin/api/payments", auth=admin_auth()).status_code == 200


def test_utr_validation_rejects_non_12_digit_values(api):
    _, client = api
    _, _, headers = register(client)
    for value in ("123", "abcdefghijkl", "12345678901", "1234567890123"):
        response = client.post("/payment/submit-utr", headers=headers, json={"utr": value})
        assert response.status_code == 422



def test_account_deletion_removes_personal_records_and_transfers_owned_family(api):
    main, client = api
    _, owner, owner_headers = register(client)
    _, member, member_headers = register(client)

    family = client.post("/family/create", headers=owner_headers, json={"displayName": "Shared family"})
    assert family.status_code == 200, family.text
    family_id = family.json()["familyId"]
    joined = client.post("/family/join", headers=member_headers, json={"inviteCode": family.json()["inviteCode"]})
    assert joined.status_code == 200, joined.text

    submitted = submit_utr(client, owner_headers, "111222333444")
    assert submitted.status_code == 200, submitted.text

    deleted = client.delete("/account-data", headers=owner_headers)
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["billingManagedBy"] == "manual_upi"
    assert client.get("/account/profile", headers=owner_headers).status_code == 401

    remaining = client.get("/family/mine", headers=member_headers)
    assert remaining.status_code == 200, remaining.text
    family_after = next(f for f in remaining.json()["families"] if f["familyId"] == family_id)
    assert family_after["ownerUid"] == member["localId"]
    assert family_after["myRole"] == "owner"

    with main.db() as conn:
        assert conn.execute("SELECT 1 FROM users WHERE uid=?", (owner["localId"],)).fetchone() is None
        assert conn.execute("SELECT 1 FROM utr_payments WHERE id=?", (submitted.json()["paymentId"],)).fetchone() is None


def test_public_privacy_and_terms_documents_are_served(api):
    _, client = api
    privacy_response = client.get("/PRIVACY_POLICY.md")
    terms_response = client.get("/TERMS_OF_SERVICE.md")
    assert privacy_response.status_code == 200
    assert "foreground service" in privacy_response.text.lower()
    assert terms_response.status_code == 200
    assert "direct upi" in terms_response.text.lower()




def test_encrypted_backup_download_and_restore_round_trip(api, monkeypatch):
    main, client = api
    monkeypatch.setenv("ADMIN_PANEL_USERNAME", admin_auth()[0])
    monkeypatch.setenv("ADMIN_PANEL_PASSWORD", admin_auth()[1])
    monkeypatch.setenv("BACKUP_ENCRYPTION_KEY", "ab" * 32)
    _, user, user_headers = register(client)

    denied = client.get("/admin/api/backup")
    assert denied.status_code == 401

    downloaded = client.get("/admin/api/backup", auth=admin_auth())
    assert downloaded.status_code == 200
    backup = downloaded.content
    assert backup.startswith(main.BACKUP_MAGIC)
    assert user["localId"].encode() not in backup
    assert b"password_hash" not in backup

    with main.db() as conn:
        users_before = conn.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"]
        conn.execute("DELETE FROM users WHERE uid=?", (user["localId"],))
    assert client.get("/account/profile", headers=user_headers).status_code == 401

    with pytest.raises(Exception):
        main.restore_backup_blob(backup, confirm_overwrite=False)
    restored = main.restore_backup_blob(backup, confirm_overwrite=True)
    assert restored["restored"] is True
    assert restored["tables"]["users"] == users_before
    assert client.get("/account/profile", headers=user_headers).status_code == 200


def test_backup_requires_valid_encryption_key(api, monkeypatch):
    main, client = api
    monkeypatch.setenv("ADMIN_PANEL_USERNAME", admin_auth()[0])
    monkeypatch.setenv("ADMIN_PANEL_PASSWORD", admin_auth()[1])
    monkeypatch.delenv("BACKUP_ENCRYPTION_KEY", raising=False)
    response = client.get("/admin/api/backup", auth=admin_auth())
    assert response.status_code == 503





def test_razorpay_recurring_routes_are_disabled_by_default(api, monkeypatch):
    _, client = api
    monkeypatch.delenv("RAZORPAY_ENABLED", raising=False)
    monkeypatch.setenv("RAZORPAY_KEY_ID", "test-key")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "test-secret")
    monkeypatch.setenv("RAZORPAY_PLAN_ID", "test-plan")
    _, _, headers = register(client)

    config = client.get("/billing/config")
    assert config.status_code == 200
    assert config.json()["provider"] == "manual_upi"
    assert config.json()["configured"] is False

    create = client.post("/payment/create-order", headers=headers)
    assert create.status_code == 503
    verify = client.post("/payment/verify", headers=headers, json={
        "razorpay_payment_id": "pay_test",
        "razorpay_subscription_id": "sub_test",
        "razorpay_signature": "invalid",
    })
    assert verify.status_code == 503
    webhook = client.post("/payment/webhook", content=b"{}")
    assert webhook.status_code == 503


def test_logout_revokes_only_the_logged_out_device_session(api):
    email, first, first_headers = register(api[1])
    second = api[1].post("/auth/login", json={"email": email, "password": "Correct-Horse-42!"})
    assert second.status_code == 200, second.text
    second_headers = {"Authorization": f"Bearer {second.json()['idToken']}"}
    logout = api[1].post("/auth/logout", json={"refreshToken": first["refreshToken"]})
    assert logout.status_code == 200
    assert api[1].get("/account/profile", headers=first_headers).status_code == 401
    # Per-device logout must not invalidate another active device session.
    assert api[1].get("/account/profile", headers=second_headers).status_code == 200


def test_access_token_is_revoked_after_logout(api):
    _, data, headers = register(api[1])
    assert api[1].get("/account/profile", headers=headers).status_code == 200
    logout = api[1].post("/auth/logout", json={"refreshToken": data["refreshToken"]})
    assert logout.status_code == 200
    assert api[1].get("/account/profile", headers=headers).status_code == 401


def test_password_change_revokes_all_existing_sessions(api):
    email, data, headers = register(api[1])
    changed = api[1].post("/auth/change-password", headers=headers, json={
        "currentPassword": "Correct-Horse-42!",
        "newPassword": "New-Correct-Horse-57!",
    })
    assert changed.status_code == 200, changed.text
    assert api[1].get("/account/profile", headers=headers).status_code == 401
    login = api[1].post("/auth/login", json={"email": email, "password": "New-Correct-Horse-57!"})
    assert login.status_code == 200, login.text


def test_login_rate_limit_is_enforced(api):
    email, _, _ = register(api[1])
    for _ in range(8):
        response = api[1].post("/auth/login", json={"email": email, "password": "wrong-password"})
        assert response.status_code == 401
    limited = api[1].post("/auth/login", json={"email": email, "password": "wrong-password"})
    assert limited.status_code == 429
    assert limited.headers.get("Retry-After") == "900"


def test_invite_rate_limit_is_enforced(api):
    main, client = api
    _, data, headers = register(client)
    with main.db() as conn:
        code = f"{__import__('secrets').randbelow(1000000):06d}"
        while conn.execute("SELECT 1 FROM invites WHERE code=?", (code,)).fetchone():
            code = f"{__import__('secrets').randbelow(1000000):06d}"
    for _ in range(8):
        response = client.post("/family/join", headers=headers, json={"inviteCode": code})
        assert response.status_code == 404
    limited = client.post("/family/join", headers=headers, json={"inviteCode": code})
    assert limited.status_code == 429


def test_adversarial_cross_user_family_and_device_isolation(api):
    main, client = api
    _, owner, owner_headers = register(client)
    _, attacker, attacker_headers = register(client)
    family_id = "family-" + uuid.uuid4().hex[:18]
    device_id = "device-" + uuid.uuid4().hex[:18]
    now = __import__("time").time()
    with main.db() as conn:
        conn.execute("INSERT INTO families(id,name,owner_uid,created) VALUES(?,?,?,?)",
                     (family_id, "Private family", owner["localId"], now))
        conn.execute("INSERT INTO members(family_id,uid,role,consent) VALUES(?,?,?,1)",
                     (family_id, owner["localId"], "owner"))
    registered = client.post("/devices/register", headers=owner_headers, json={
        "deviceId": device_id, "deviceName": "Owner phone", "platform": "android"
    })
    assert registered.status_code == 200, registered.text

    # The unrelated account cannot enumerate family devices or family locations.
    assert client.get("/devices", params={"familyId": family_id}, headers=attacker_headers).status_code == 403
    assert client.get("/location/family", params={"familyId": family_id}, headers=attacker_headers).status_code == 403
    # Nor can it delete a device by guessing/learning its identifier.
    assert client.delete(f"/devices/{device_id}", headers=attacker_headers).status_code == 404
    # Owner can still see and manage their own device.
    own = client.get("/devices", headers=owner_headers)
    assert own.status_code == 200
    assert any(item["deviceId"] == device_id for item in own.json()["devices"])



def test_tampered_backup_is_rejected_without_changing_live_database(api, monkeypatch):
    main, client = api
    monkeypatch.setenv("BACKUP_ENCRYPTION_KEY", "cd" * 32)
    _, user, user_headers = register(client)

    backup = bytearray(main.create_backup_blob())
    backup[-1] ^= 0x01  # Corrupt the AES-GCM authentication tag.

    with pytest.raises(Exception):
        main.restore_backup_blob(bytes(backup), confirm_overwrite=True)

    # Authentication is checked before any destructive database operation.
    assert client.get("/account/profile", headers=user_headers).status_code == 200
    with main.db() as conn:
        row = conn.execute("SELECT uid FROM users WHERE uid=?", (user["localId"],)).fetchone()
    assert row is not None



def test_device_live_location_endpoint_persists_coordinates_and_timestamp(api):
    main, client = api
    _, user, headers = register(client)
    family = client.post("/family/create", headers=headers, json={"displayName": "Location test"})
    assert family.status_code == 200, family.text
    family_id = family.json()["familyId"]
    device_id = "device-" + uuid.uuid4().hex[:18]
    registered = client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Test Android", "platform": "android"
    })
    assert registered.status_code == 200, registered.text
    consent = client.post("/family/consent", headers=headers, json={
        "familyId": family_id, "shareLocation": True
    })
    assert consent.status_code == 200, consent.text
    device_consent = client.post("/api/privacy/consent", headers=headers, json={"deviceId":device_id,"location":True,"battery":True})
    assert device_consent.status_code == 200, device_consent.text
    update = client.post("/devices/location", headers=headers, json={
        "familyId": family_id, "deviceId": device_id,
        "latitude": 13.0827, "longitude": 80.2707,
        "accuracyMeters": 12.5, "batteryPercent": 88,
        "capturedAt": datetime.now(timezone.utc).isoformat()
    })
    assert update.status_code == 200, update.text
    response = client.get("/devices", headers=headers)
    assert response.status_code == 200, response.text
    device = next(item for item in response.json()["devices"] if item["deviceId"] == device_id)
    assert device["location"]["latitude"] == 13.0827
    assert device["location"]["longitude"] == 80.2707
    assert device["location"]["updatedAt"] is not None
    with main.db() as conn:
        row = conn.execute("SELECT lat,lon,location_updated_at FROM devices WHERE device_id=?", (device_id,)).fetchone()
        assert row is not None and row["lat"] == 13.0827 and row["lon"] == 80.2707
        assert row["location_updated_at"] is not None


def test_device_location_requires_explicit_family_consent(api):
    _, client = api
    _, _, headers = register(client)
    family = client.post("/family/create", headers=headers, json={"displayName": "No consent"})
    family_id = family.json()["familyId"]
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Consent test", "platform": "android"
    }).status_code == 200
    denied = client.post("/devices/location", headers=headers, json={
        "familyId": family_id, "deviceId": device_id,
        "latitude": 13.0, "longitude": 80.0,
        "capturedAt": datetime.now(timezone.utc).isoformat()
    })
    assert denied.status_code == 403


def test_device_summary_endpoint_persists_owner_only_aggregates(api):
    main, client = api
    _, _, owner_headers = register(client)
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post("/devices/register", headers=owner_headers, json={
        "deviceId": device_id, "deviceName": "Summary test phone", "deviceModel": "Pixel test", "platform": "android"
    }).status_code == 200
    assert client.post("/api/privacy/consent", headers=owner_headers, json={"deviceId":device_id,"summaries":True,"battery":True}).status_code == 200
    payload = {
        "installed_apps": ["Calendar", "Maps"],
        "screen_time_minutes": 125,
        "today_calls_count": 4,
        "today_calls_duration_sec": 360,
        "contacts_count": 83,
        "battery_percent": 76,
        "storage_used_bytes": 12884901888,
        "storage_total_bytes": 68719476736,
        "location_granted": True,
        "usage_granted": True,
        "calls_granted": True,
        "contacts_granted": True,
        "apps_sync_enabled": True,
        "calls_contacts_sync_enabled": True,
    }
    updated = client.post(f"/api/devices/{device_id}/summary", headers=owner_headers, json=payload)
    assert updated.status_code == 200, updated.text
    invalid_storage = dict(payload, storage_used_bytes=68719476737)
    rejected_storage = client.post(f"/api/devices/{device_id}/summary", headers=owner_headers, json=invalid_storage)
    assert rejected_storage.status_code == 422
    listed = client.get("/devices", headers=owner_headers)
    assert listed.status_code == 200
    device = next(item for item in listed.json()["devices"] if item["deviceId"] == device_id)
    assert device["installed_apps"] == ["Calendar", "Maps"]
    assert device["screen_time_minutes"] == 125
    assert device["today_calls_count"] == 4
    assert device["today_calls_duration_sec"] == 360
    assert device["contacts_count"] == 83
    assert device["batteryPercent"] == 76
    assert device["deviceModel"] == "Pixel test"
    assert device["storageUsedBytes"] == 12884901888
    assert device["storageTotalBytes"] == 68719476736
    assert device["sms_summary_enabled"] is False
    assert device["sms_today_count"] is None
    assert device["location_granted"] is True
    assert device["usage_granted"] is True
    assert device["calls_granted"] is True
    assert device["contacts_granted"] is True
    assert device["apps_sync_enabled"] is True
    assert device["calls_contacts_sync_enabled"] is True
    assert device["summary_last_synced_at"] is not None
    with main.db() as conn:
        row = conn.execute("SELECT location_granted,usage_granted,calls_granted,contacts_granted,summary_last_synced_at FROM devices WHERE device_id=?", (device_id,)).fetchone()
        assert row["location_granted"] == 1 and row["usage_granted"] == 1
        assert row["calls_granted"] == 1 and row["contacts_granted"] == 1
        assert row["summary_last_synced_at"] is not None


def test_device_summary_rejects_cross_account_access_and_unknown_fields(api):
    _, client = api
    _, _, owner_headers = register(client)
    _, _, attacker_headers = register(client)
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post("/devices/register", headers=owner_headers, json={
        "deviceId": device_id, "deviceName": "Private phone", "platform": "android"
    }).status_code == 200
    payload = {
        "installed_apps": ["Clock"], "screen_time_minutes": 10,
        "today_calls_count": 1, "today_calls_duration_sec": 30,
        "contacts_count": 5,
    }
    assert client.post(f"/devices/{device_id}/summary", headers=attacker_headers, json=payload).status_code == 404
    assert client.post(f"/devices/{device_id}/summary", headers=owner_headers,
                       json={**payload, "phone_numbers": ["00000000000"]}).status_code == 422
    own = client.get("/devices", headers=owner_headers).json()["devices"]
    device = next(item for item in own if item["deviceId"] == device_id)
    assert device["installed_apps"] == [] and device["today_calls_count"] == 0


def test_device_summary_requires_authentication_and_valid_ranges(api):
    _, client = api
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post(f"/devices/{device_id}/summary", json={}).status_code == 401
    _, _, headers = register(client)
    assert client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Range test", "platform": "android"
    }).status_code == 200
    invalid = client.post(f"/devices/{device_id}/summary", headers=headers, json={
        "installed_apps": ["Clock"], "screen_time_minutes": 1441,
        "today_calls_count": 0, "today_calls_duration_sec": 0, "contacts_count": 0
    })
    assert invalid.status_code == 422


def test_family_device_listing_does_not_expose_owner_summary(api):
    main, client = api
    _, user, headers = register(client)
    family_id = "family-" + uuid.uuid4().hex[:18]
    device_id = "device-" + uuid.uuid4().hex[:18]
    now = __import__("time").time()
    with main.db() as conn:
        conn.execute("INSERT INTO families(id,name,owner_uid,created) VALUES(?,?,?,?)",
                     (family_id, "Summary privacy", user["localId"], now))
        conn.execute("INSERT INTO members(family_id,uid,role,consent) VALUES(?,?,?,1)",
                     (family_id, user["localId"], "owner"))
    assert client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Owner device", "platform": "android"
    }).status_code == 200
    assert client.post("/api/privacy/consent", headers=headers, json={"deviceId":device_id,"summaries":True}).status_code == 200
    payload = {"installed_apps":["Mail"],"screen_time_minutes":30,"today_calls_count":2,
               "today_calls_duration_sec":60,"contacts_count":10}
    assert client.post(f"/devices/{device_id}/summary",headers=headers,json=payload).status_code == 200
    family_response = client.get("/devices",params={"familyId":family_id},headers=headers)
    assert family_response.status_code == 200
    family_device = next(item for item in family_response.json()["devices"] if item["deviceId"]==device_id)
    assert "installed_apps" not in family_device
    assert "contacts_count" not in family_device


def test_profile_api_owner_scope_and_billing_isolation(api):
    _, client = api
    _, user, headers = register(client)
    before = client.get("/billing/status", headers=headers).json()
    saved = client.put("/api/profile", headers=headers, json={"name":"Owner Name","phone":"+91 98765 43210"})
    assert saved.status_code == 200, saved.text
    loaded = client.get("/api/profile", headers=headers)
    assert loaded.status_code == 200 and loaded.json()["name"] == "Owner Name"
    assert loaded.json()["phone"] == "+91 98765 43210" and loaded.json()["uid"] == user["localId"]
    assert client.get("/api/profile").status_code == 401
    after = client.get("/billing/status", headers=headers).json()
    assert {k:v for k,v in after.items() if k != "trial"} == {k:v for k,v in before.items() if k != "trial"}
    assert after["trial"]["active"] == before["trial"]["active"]
    assert after["trial"]["endsAt"] == before["trial"]["endsAt"]
    # Remaining seconds are time-dependent and may tick between requests.
    assert abs(after["trial"]["secondsRemaining"] - before["trial"]["secondsRemaining"]) <= 2


def test_privacy_consent_owner_scope_and_default_off(api):
    _, client = api
    _, _, owner_headers = register(client)
    _, _, attacker_headers = register(client)
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post("/devices/register", headers=owner_headers, json={"deviceId":device_id,"deviceName":"Owner device","platform":"android"}).status_code == 200
    initial = client.get("/api/privacy/consent", params={"device_id":device_id}, headers=owner_headers)
    assert initial.status_code == 200
    assert initial.json()["location"] is False and initial.json()["battery"] is False and initial.json()["summaries"] is False
    assert client.get("/api/privacy/consent", params={"device_id":device_id}, headers=attacker_headers).status_code == 404
    assert client.post("/api/privacy/consent", headers=attacker_headers, json={"deviceId":device_id,"summaries":True}).status_code == 404


def test_summary_upload_blocked_and_cleared_after_consent_off(api):
    main, client = api
    _, _, headers = register(client)
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post("/devices/register", headers=headers, json={"deviceId":device_id,"deviceName":"Phone","platform":"android"}).status_code == 200
    assert client.post("/api/privacy/consent", headers=headers, json={"deviceId":device_id,"summaries":True}).status_code == 200
    payload={"installed_apps":["Calendar"],"screen_time_minutes":20,"today_calls_count":1,"today_calls_duration_sec":30,"contacts_count":5,"storage_used_bytes":1024,"storage_total_bytes":4096}
    assert client.post(f"/api/devices/{device_id}/summary", headers=headers, json=payload).status_code == 200
    before_revoke = next(item for item in client.get("/devices", headers=headers).json()["devices"] if item["deviceId"] == device_id)
    assert before_revoke["storageUsedBytes"] == 1024
    assert client.post("/api/privacy/consent", headers=headers, json={"deviceId":device_id,"summaries":False}).status_code == 200
    after_revoke = next(item for item in client.get("/devices", headers=headers).json()["devices"] if item["deviceId"] == device_id)
    assert after_revoke["storageUsedBytes"] is None and after_revoke["storageTotalBytes"] is None
    assert client.post(f"/api/devices/{device_id}/summary", headers=headers, json=payload).status_code == 403
    with main.db() as c:
        row=c.execute("SELECT installed_apps,screen_time_minutes,today_calls_count FROM devices WHERE device_id=?",(device_id,)).fetchone()
    assert row["installed_apps"] == "[]" and row["screen_time_minutes"] == 0 and row["today_calls_count"] == 0


def test_location_upload_requires_device_consent_and_honors_off(api):
    _, client = api
    _, _, headers = register(client)
    family=client.post("/family/create",headers=headers,json={"displayName":"Location"})
    family_id=family.json()["familyId"]
    device_id="device-"+uuid.uuid4().hex[:18]
    assert client.post("/devices/register",headers=headers,json={"deviceId":device_id,"deviceName":"Phone","platform":"android"}).status_code==200
    assert client.post("/family/consent",headers=headers,json={"familyId":family_id,"shareLocation":True}).status_code==200
    payload={"familyId":family_id,"deviceId":device_id,"latitude":13.0,"longitude":80.0,"capturedAt":datetime.now(timezone.utc).isoformat()}
    assert client.post("/devices/location",headers=headers,json=payload).status_code==403
    assert client.post("/api/privacy/consent",headers=headers,json={"deviceId":device_id,"location":True}).status_code==200
    assert client.post("/devices/location",headers=headers,json=payload).status_code==200
    assert client.post("/api/privacy/consent",headers=headers,json={"deviceId":device_id,"location":False}).status_code==200
    assert client.post("/devices/location",headers=headers,json=payload).status_code==403


def test_sms_summary_consent_can_be_enabled_and_revoked_and_blocks_upload(api):
    _, client = api
    _, _, headers = register(client)
    device_id = "device-sms-consent-0001"
    registered = client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Test device", "platform": "android"
    })
    assert registered.status_code == 200, registered.text

    enabled = client.post("/api/privacy/consent", headers=headers, json={
        "deviceId": device_id, "sms_summary": True
    })
    assert enabled.status_code == 200, enabled.text
    assert enabled.json()["sms_summary"] is True

    uploaded = client.post(f"/api/devices/{device_id}/sms-summary", headers=headers, json={
        "sms_today_count": 7, "sms_safety_status": "review"
    })
    assert uploaded.status_code == 200, uploaded.text
    shared_device = next(item for item in client.get("/devices", headers=headers).json()["devices"] if item["deviceId"] == device_id)
    assert shared_device["sms_summary_enabled"] is True
    assert shared_device["sms_today_count"] == 7

    revoked = client.post("/api/privacy/consent", headers=headers, json={
        "deviceId": device_id, "sms_summary": False
    })
    assert revoked.status_code == 200, revoked.text
    assert revoked.json()["sms_summary"] is False
    hidden_device = next(item for item in client.get("/devices", headers=headers).json()["devices"] if item["deviceId"] == device_id)
    assert hidden_device["sms_summary_enabled"] is False
    assert hidden_device["sms_today_count"] is None
    blocked = client.post(f"/api/devices/{device_id}/sms-summary", headers=headers, json={
        "sms_today_count": 8, "sms_safety_status": "safe"
    })
    assert blocked.status_code == 403


def test_sos_alerts_are_authenticated_and_tenant_isolated(api):
    _, client = api
    _, _, owner_headers = register(client)
    _, _, other_headers = register(client)
    device_id = "device-sos-owner-0001"
    registered = client.post("/devices/register", headers=owner_headers, json={
        "deviceId": device_id, "deviceName": "Owner phone", "platform": "android"
    })
    assert registered.status_code == 200, registered.text
    consent = client.post("/api/privacy/consent", headers=owner_headers, json={
        "deviceId": device_id, "location": True
    })
    assert consent.status_code == 200, consent.text
    alert = client.post(f"/api/devices/{device_id}/sos", headers=owner_headers, json={
        "message": "Need assistance", "latitude": 17.385, "longitude": 78.4867,
        "accuracyMeters": 20, "capturedAt": datetime.now(timezone.utc).isoformat()
    })
    assert alert.status_code == 200, alert.text
    listed = client.get(f"/api/devices/{device_id}/sos", headers=owner_headers)
    assert listed.status_code == 200, listed.text
    assert listed.json()["count"] == 1
    assert listed.json()["alerts"][0]["alertId"] == alert.json()["alertId"]
    assert client.get(f"/api/devices/{device_id}/sos", headers=other_headers).status_code == 404
    assert client.get(f"/api/devices/{device_id}/sos").status_code == 401


def test_expired_manual_upi_entitlement_falls_back_to_free(api, monkeypatch):
    main, client = api
    _, user, headers = register(client)
    uid = user["localId"]
    # Capture one real UTC epoch after registration, then place both persisted
    # timestamps a full day beyond their relevant expiry boundaries. Numeric
    # epoch values are timezone-independent in SQLite and PostgreSQL.
    now = __import__("time").time()

    # Simulate an expired 30-day entitlement and an account well beyond its trial.
    with main.db() as conn:
        conn.execute("UPDATE users SET created=? WHERE uid=?", (now - main.TRIAL_SECONDS - 24 * 60 * 60, uid))
        conn.execute("DELETE FROM entitlements WHERE uid=?", (uid,))
        conn.execute(
            """INSERT INTO entitlements(uid,status,product_id,base_plan_id,token_hash,updated,expires_at)
               VALUES(?,?,?,?,?,?,?)""",
            (uid, "verified_active", "princecircle_upi_manual_1999", "30-days",
             "upi:expired-regression", now - 31 * 24 * 60 * 60, now - 24 * 60 * 60),
        )
        created = conn.execute("SELECT created FROM users WHERE uid=?", (uid,)).fetchone()["created"]
        expiry = conn.execute("SELECT expires_at FROM entitlements WHERE uid=?", (uid,)).fetchone()["expires_at"]
        assert float(created) < now - main.TRIAL_SECONDS
        assert float(expiry) < now

    # Do not monkeypatch time.time globally: auth-token expiry validation uses
    # the same stdlib module and would incorrectly expire the freshly issued token.
    billing = client.get("/billing/status", headers=headers).json()
    assert billing["plan"] == "free", billing
    assert billing["premium"] is False
    assert float(billing["expiresAt"]) < __import__("time").time()

    profile = client.get("/account/profile", headers=headers).json()
    assert profile["plan"] == "free"
    assert profile["premium"] is False

def test_live_sharing_is_one_session_per_24_hours_and_expires_after_one_minute(api, monkeypatch):
    import json
    import time

    main, client = api
    monkeypatch.setenv("METERED_DOMAIN", "princecircle-test.metered.live")
    monkeypatch.setenv("METERED_SECRET_KEY", "test-secret")
    _, _, headers = register(client)
    device_id = "device-" + uuid.uuid4().hex[:18]
    registered = client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Sharing test phone", "platform": "android"
    })
    assert registered.status_code == 200, registered.text

    class FakeResponse:
        def __init__(self, payload):
            self.payload = json.dumps(payload).encode()
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def read(self, _limit=None):
            return self.payload

    calls = []
    def fake_urlopen(request, timeout=12):
        calls.append(request.full_url if hasattr(request, "full_url") else str(request))
        if len(calls) == 1:
            return FakeResponse({"apiKey": "temporary-test-key"})
        if len(calls) == 2:
            return FakeResponse([{"urls": ["turn:princecircle-test.metered.live"], "username": "temporary-user", "credential": "temporary-pass"}])
        raise AssertionError("Unexpected extra Metered request")

    monkeypatch.setattr(main.urllib.request, "urlopen", fake_urlopen)
    started_at = time.time()
    first = client.post("/api/webrtc/sessions", headers=headers, json={
        "deviceId": device_id, "consentAccepted": True
    })
    assert first.status_code == 200, first.text + " · mocked calls=" + repr(calls)
    assert len(calls) == 2
    assert 55 <= first.json()["expiresAt"] - started_at <= 61

    second = client.post("/api/webrtc/sessions", headers=headers, json={
        "deviceId": device_id, "consentAccepted": True
    })
    assert second.status_code == 429
    assert "24 hours" in second.json()["detail"]


def test_live_sharing_requires_premium_after_trial(api, monkeypatch):
    import time

    main, client = api
    monkeypatch.setenv("METERED_DOMAIN", "princecircle-test.metered.live")
    monkeypatch.setenv("METERED_SECRET_KEY", "test-secret")
    _, user, headers = register(client)
    device_id = "device-" + uuid.uuid4().hex[:18]
    assert client.post("/devices/register", headers=headers, json={
        "deviceId": device_id, "deviceName": "Free plan phone", "platform": "android"
    }).status_code == 200
    with main.db() as conn:
        conn.execute("UPDATE users SET created=? WHERE uid=?", (time.time() - main.TRIAL_SECONDS - 60, user["localId"]))
    denied = client.post("/api/webrtc/sessions", headers=headers, json={
        "deviceId": device_id, "consentAccepted": True
    })
    assert denied.status_code == 402

