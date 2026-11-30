"""Opt-in live E2E checks for the isolated FamilyGuard CI bot account.

All write operations are scoped to the dedicated e2e_ci_bot account and a
freshly generated device ID. The account is deleted in a finally block.
"""
import os
import re
import secrets
from datetime import datetime, timezone
from urllib.parse import urljoin

import requests

DEFAULT_LIVE_URL = "https://princehacker.onrender.com"
BASE_URL = (
    os.getenv("LIVE_BASE_URL")
    or os.getenv("RENDER_EXTERNAL_URL")
    or DEFAULT_LIVE_URL
).rstrip("/")
BOT_EMAIL = f"e2e_ci_{secrets.token_hex(12)}@example.com"
TIMEOUT = (10, 30)


def request(method, path, *, token=None, expected=None, **kwargs):
    headers = kwargs.pop("headers", {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    response = requests.request(
        method, urljoin(BASE_URL + "/", path.lstrip("/")),
        headers=headers, timeout=TIMEOUT, allow_redirects=True, **kwargs
    )
    if expected is not None:
        assert response.status_code in expected, (
            f"{method} {path}: expected {expected}, got "
            f"{response.status_code}: {response.text[:500]}"
        )
    assert response.status_code < 500, (
        f"{method} {path} returned server error {response.status_code}: "
        f"{response.text[:500]}"
    )
    return response


def test_live_familyguard_end_to_end():
    # Read-only deployment checks first.
    health = request("GET", "/health", expected={200}).json()
    assert health.get("status") == "ok", health
    assert health.get("databaseConnected") is True, health
    assert health.get("service") == "PrinceCircle API", health

    # Browser entry points must serve HTML on the deployed Render service.
    for path in ("/", "/login", "/dashboard", "/admin"):
        page = request("GET", path, expected={200})
        assert "text/html" in page.headers.get("content-type", "").lower(), (
            f"{path} did not return HTML"
        )

    # Canonical static files and the slash-form admin alias must also resolve.
    for path in ("/login.html", "/dashboard.html", "/admin/"):
        request("GET", path, expected={200})

    admin_html = request("GET", "/admin", expected={200}).text
    assert "<title>PrinceCircle Admin</title>" in admin_html, "Admin page still has stale branding"
    assert "src='/princecircle-logo.jpg'" in admin_html, "Admin page logo path is incorrect"
    assert "Golden Prince" not in admin_html, "Admin page still contains old product branding"
    logo = request("GET", "/princecircle-logo.jpg", expected={200})
    assert logo.headers.get("content-type", "").lower().startswith("image/"), "PrinceCircle logo asset is not served as an image"
    api_info = request("GET", "/api", expected={200}).json()
    assert api_info.get("service") == "PrinceCircle API", api_info
    version_info = request("GET", "/app/latest-version", expected={200}).json()
    assert version_info.get("apkUrl", "").endswith("/PrinceCircle-release-signed.apk"), "APK update endpoint still points to an old release asset"
    assert "PrinceCircle" in version_info.get("releaseNotes", ""), "APK update endpoint has stale branding"

    dashboard_html = request("GET", "/dashboard", expected={200}).text
    assert '<meta name="princecircle-dashboard" content="react-production"' in dashboard_html, "Deployed dashboard is not the production React entry point"
    assert '<div id="root"></div>' in dashboard_html, "React dashboard root is missing from the deployed page"
    bundle_match = re.search(r'<script[^>]+src="([^"]+\.js)"', dashboard_html)
    assert bundle_match, "React dashboard production JavaScript bundle is not linked"
    dashboard_bundle = request("GET", bundle_match.group(1), expected={200}).text
    for feature in (
        "Welcome to PrinceCircle", "CALLS TODAY", "SMS TODAY", "Screen Sharing",
        "Live Sharing", "Send family alert", "3-DAY FREE TRIAL", "Photos",
        "INSTALLED APPS", "RECENT LOCATION HISTORY", "Export Data",
    ):
        assert feature in dashboard_bundle, f"React dashboard bundle is missing: {feature}"

    password = secrets.token_urlsafe(32)
    token = None
    device_id = "e2e-" + secrets.token_hex(18)
    account_created = False
    try:
        registered = request(
            "POST", "/auth/register", expected={200, 409},
            json={"email": BOT_EMAIL, "password": password},
        )
        if registered.status_code == 409:
            # A pre-existing bot is accepted only when its password is supplied
            # as a GitHub Actions secret; never guess or reset credentials.
            assert os.getenv("LIVE_E2E_TEST_PASSWORD"), (
                "CI bot already exists; set LIVE_E2E_TEST_PASSWORD as an Actions secret"
            )
        else:
            account_created = True

        logged_in = request(
            "POST", "/auth/login", expected={200},
            json={"email": BOT_EMAIL, "password": password},
        ).json()
        token = logged_in.get("idToken")
        assert token, f"Login response did not contain idToken: {logged_in}"
        profile = request("GET", "/account/profile", token=token, expected={200}).json()
        assert profile, "Authenticated profile response was empty"

        # Dashboard data sources: Overview, Location History, consented device summaries,
        # and Premium/₹1,999 monthly plan. Family APIs remain covered as backend compatibility.
        request("GET", "/account/profile", token=token, expected={200})
        request("GET", "/family/mine", token=token, expected={200})
        request("GET", "/devices", token=token, expected={200})
        billing = request("GET", "/billing/status", token=token, expected={200}).json()
        assert "plan" in billing or "status" in billing, billing
        billing_config = request("GET", "/billing/config", token=token, expected={200}).json()
        assert billing_config.get("amount") == 199900, billing_config
        assert billing_config.get("displayPrice") == "₹1,999 / 30 days", billing_config
        upi = request("GET", "/payment/upi-config", token=token, expected={200}).json()
        assert upi.get("enabled") is True, "UPI is not configured: set ADMIN_UPI_ID on Render"
        assert upi.get("amount") == 199900, upi
        assert "am=1999.00" in upi.get("upiUri", ""), upi

        # Synthetic CI-only UTR: pending state, duplicate protection, and no premature Premium grant.
        synthetic_utr = f"{secrets.randbelow(10**12):012d}"
        submitted = request("POST", "/payment/submit-utr", token=token, expected={200}, json={"utr": synthetic_utr}).json()
        assert submitted.get("submitted") is True and submitted.get("status") == "pending", submitted
        history = request("GET", "/payment/my-utr", token=token, expected={200}).json()
        assert any(p.get("utr") == synthetic_utr and p.get("status") == "pending" and p.get("amount_paise") == 199900 for p in history.get("payments", [])), history
        duplicate = request("POST", "/payment/submit-utr", token=token, expected={409}, json={"utr": synthetic_utr})
        assert duplicate.status_code == 409
        pending_billing = request("GET", "/billing/status", token=token, expected={200}).json()
        assert pending_billing.get("plan") != "premium", pending_billing

        # Admin payment review is protected from anonymous access.
        admin_unauthorized = request("GET", "/admin/api/payments?status=pending", expected={401, 503})
        assert admin_unauthorized.status_code in (401, 503)

        # Register a uniquely named CI-only device.
        request(
            "POST", "/devices/register", token=token, expected={200},
            json={
                "deviceId": device_id,
                "deviceName": "FamilyGuard CI E2E device",
                "platform": "android",
            },
        )

        # Enable only the test device's location and aggregate-summary consent.
        enabled = request(
            "POST", "/api/privacy/consent", token=token, expected={200},
            json={
                "deviceId": device_id,
                "location": True,
                "battery": False,
                "summaries": True,
                "sms_summary": True,
            },
        ).json()
        assert enabled.get("location") is True and enabled.get("sms_summary") is True, enabled

        # Exercise the installed-app / screen-time summary API with synthetic,
        # non-personal CI data and verify it appears only on this test device.
        synthetic_summary = {
            "installed_apps": ["FamilyGuard E2E Synthetic App"],
            "screen_time_minutes": 17,
            "today_calls_count": 0,
            "today_calls_duration_sec": 0,
            "contacts_count": 0,
            "location_granted": False,
            "usage_granted": True,
            "calls_granted": False,
            "contacts_granted": False,
            "apps_sync_enabled": True,
            "calls_contacts_sync_enabled": False,
        }
        request(
            "POST", f"/api/devices/{device_id}/summary",
            token=token, expected={200}, json=synthetic_summary,
        )
        device_snapshot = request(
            "GET", "/devices", token=token, expected={200}
        ).json()
        synthetic_device = next(
            item for item in device_snapshot.get("devices", [])
            if item.get("deviceId") == device_id
        )
        assert synthetic_device.get("installed_apps") == [
            "FamilyGuard E2E Synthetic App"
        ], synthetic_device
        assert synthetic_device.get("screen_time_minutes") == 17, synthetic_device

        # Invalid bearer tokens must not create SOS alerts.
        now = datetime.now(timezone.utc).isoformat()
        sos_payload = {
            "message": "Automated CI test alert - no emergency",
            "latitude": 0.0,
            "longitude": 0.0,
            "accuracyMeters": 1000,
            "capturedAt": now,
        }
        invalid = request(
            "POST", f"/api/devices/{device_id}/sos",
            headers={"Authorization": "Bearer invalid-ci-token"},
            expected={401, 403}, json=sos_payload,
        )
        assert invalid.status_code in (401, 403)

        # Valid test account can create, observe and resolve its own test alert.
        created = request(
            "POST", f"/api/devices/{device_id}/sos",
            token=token, expected={200}, json=sos_payload,
        ).json()
        alert_id = created.get("alertId")
        assert alert_id, created
        alerts = request(
            "GET", f"/api/devices/{device_id}/sos",
            token=token, expected={200},
        ).json()
        assert any(item.get("alertId") == alert_id for item in alerts.get("alerts", [])), alerts
        resolved = request(
            "POST", f"/api/devices/{device_id}/sos/{alert_id}/resolve",
            token=token, expected={200},
        ).json()
        assert resolved.get("status") == "resolved", resolved

        # Turn consent OFF for this CI device and verify Android's consent-sync
        # read returns false before attempting either upload.
        off = request(
            "POST", "/api/privacy/consent", token=token, expected={200},
            json={
                "deviceId": device_id,
                "location": False,
                "battery": False,
                "summaries": False,
                "sms_summary": False,
            },
        ).json()
        assert off.get("location") is False and off.get("sms_summary") is False, off
        sync = request(
            "GET", f"/api/privacy/consent?device_id={device_id}",
            token=token, expected={200},
        ).json()
        assert sync.get("location") is False
        assert sync.get("summaries") is False
        assert sync.get("sms_summary") is False

        blocked_location = request(
            "POST", "/location/update", token=token, expected={403},
            json={
                "latitude": 0.0,
                "longitude": 0.0,
                "accuracyMeters": 1000,
                "capturedAt": datetime.now(timezone.utc).isoformat(),
                "familyId": "ci-test-family-not-used",
                "deviceId": device_id,
            },
        )
        assert blocked_location.status_code == 403

        blocked_sms = request(
            "POST", f"/api/devices/{device_id}/sms-summary",
            token=token, expected={403},
            json={"sms_today_count": 1, "sms_safety_status": "safe"},
        )
        assert blocked_sms.status_code == 403

        blocked_summary = request(
            "POST", f"/api/devices/{device_id}/summary",
            token=token, expected={403}, json=synthetic_summary,
        )
        assert blocked_summary.status_code == 403

        # Re-enable the synthetic device solely to read its now-empty history
        # and aggregate summary; consent OFF already purged these test-device
        # fields in the backend.
        restored = request(
            "POST", "/api/privacy/consent", token=token, expected={200},
            json={
                "deviceId": device_id,
                "location": True,
                "battery": False,
                "summaries": True,
                "sms_summary": True,
            },
        ).json()
        assert restored.get("location") is True and restored.get("sms_summary") is True
        cleared_snapshot = request(
            "GET", "/devices", token=token, expected={200}
        ).json()
        cleared_device = next(
            item for item in cleared_snapshot.get("devices", [])
            if item.get("deviceId") == device_id
        )
        assert cleared_device.get("installed_apps") == [], cleared_device
        assert cleared_device.get("screen_time_minutes") == 0, cleared_device
        history = request(
            "GET", f"/api/devices/{device_id}/locations",
            token=token, expected={200},
        ).json()
        assert history.get("count") == 0 and history.get("locations") == [], history
        sms = request(
            "GET", f"/api/devices/{device_id}/sms-summary",
            token=token, expected={200},
        ).json()
        assert sms.get("sms_today_count") in (None, 0), sms

        # Confirm remaining dashboard sections still respond after the flow.
        request("GET", "/account/profile", token=token, expected={200})
        request("GET", "/family/mine", token=token, expected={200})
        request("GET", "/billing/status", token=token, expected={200})
    finally:
        # Delete the entire synthetic account (and its device/SOS data).
        if token:
            cleanup = request("DELETE", "/account-data", token=token, expected={200})
            assert cleanup.json().get("deleted") is True
