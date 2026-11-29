"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("web/dashboard.html", "utf8");
const homepage = fs.readFileSync("web/index.html", "utf8");
assert.match(homepage, /releases\/latest\/download\/PrinceCircle-release-signed\.apk/, "Homepage APK download must match the published release asset");
assert.doesNotMatch(homepage, /releases\/latest\/download\/Golden Prince-release-signed\.apk/, "Homepage must not use the old broken APK filename");
assert.match(html, /releases\/latest\/download\/PrinceCircle-release-signed\.apk/, "Dashboard APK download must match the published release asset");
const requiredTabs = [
  "overview",
  "profile",
  "devices",
  "payments",
  "privacy",
  "location-history",
  "installed-apps",
  "live-sharing",
  "media-gallery",
  "premium",
];

for (const tab of requiredTabs) {
  assert.match(html, new RegExp('data-tab="' + tab + '"'), "Missing dashboard tab: " + tab);
  assert.match(html, new RegExp('id="tab-' + tab + '"'), "Missing dashboard panel: " + tab);
}
for (const script of ["/dashboard.js", "/dashboard-features.js", "/media-gallery.js"]) {
  assert.ok(html.includes('src="' + script), "Missing dashboard script: " + script);
}
assert.doesNotMatch(html, /data-tab="(?:family|sos|sos-alerts)"/i, "Removed Family/SOS tabs must not return");
assert.match(html, /id="fg-sync-now"/, "Dashboard must expose the Sync Now control");
assert.match(html, /id="fg-export-data"/, "Dashboard must expose the JSON export control");
assert.match(fs.readFileSync("backend/main.py", "utf8"), /@app\.get\("\/payment\/my-utr"\)/, "JSON export payment endpoint must exist");
assert.match(fs.readFileSync("backend/main.py", "utf8"), /@app\.get\("\/api\/media"\)/, "JSON export media endpoint must exist");
assert.ok(fs.readFileSync("web/dashboard.js", "utf8").includes('["sms_summary","SMS safety summary"]'), "Privacy tab must expose SMS summary consent");
assert.ok(fs.readFileSync("web/dashboard.js", "utf8").includes("Number(c.amount)"), "UPI amount must come from backend configuration");
assert.ok(fs.readFileSync("web/dashboard-features.js", "utf8").includes("Premium ₹1,999/month"), "Overview must not show a stale hard-coded Premium price");

const js = [
  fs.readFileSync("web/dashboard.js", "utf8"),
  fs.readFileSync("web/dashboard-features.js", "utf8"),
  fs.readFileSync("web/media-gallery.js", "utf8"),
].join("\n");
for (const id of [
  "device-list", "consent-controls", "payment-history", "fg-overview-account",
  "fg-location-content", "fg-app-content", "fg-live-sessions", "fg-live-video",
  "fg-media-content", "fg-refresh-media", "fg-sync-now", "fg-export-data", "fg-sync-status",
]) {
  assert.ok(html.includes('id="' + id + '"'), "Dashboard HTML is missing required control: " + id);
  assert.ok(js.includes(id), "Dashboard scripts no longer reference required control: " + id);
}
const featureJs = fs.readFileSync("web/dashboard-features.js", "utf8");
assert.ok(featureJs.includes('api("/api/profile")'), "Overview must use the profile endpoint that returns the display name");
const backend = fs.readFileSync("backend/main.py", "utf8");
assert.ok(backend.includes("payload.today_calls_count if payload.calls_contacts_sync_enabled else 0"), "Call totals must be cleared when calls/contacts sync is OFF");
assert.ok(backend.includes("payload.contacts_count if payload.calls_contacts_sync_enabled else 0"), "Contact totals must be cleared when calls/contacts sync is OFF");
process.stdout.write("PrinceCircle dashboard smoke checks passed.\n");
