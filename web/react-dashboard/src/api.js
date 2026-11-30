const API = window.location.origin;

function authHeaders(extra = {}) {
  const token = localStorage.getItem("fg_token") || "";
  return { ...(token ? { Authorization: "Bearer " + token } : {}), ...extra };
}
async function request(path, options = {}, retry = true) {
  const refreshToken = localStorage.getItem("fg_refresh") || "";
  const response = await fetch(API + path, {
    ...options,
    headers: authHeaders({ ...(options.body instanceof Blob ? {} : { "Content-Type": "application/json" }), ...(options.headers || {}) })
  });
  const type = response.headers.get("content-type") || "";
  const data = type.includes("application/json") ? await response.json().catch(() => ({})) : await response.blob();
  if (response.status === 401 && retry && refreshToken) {
    const renewed = await fetch(API + "/auth/refresh", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken })
    });
    const session = await renewed.json().catch(() => ({}));
    if (renewed.ok && session.idToken && session.refreshToken) {
      localStorage.setItem("fg_token", session.idToken);
      localStorage.setItem("fg_refresh", session.refreshToken);
      return request(path, options, false);
    }
  }
  if (response.status === 401) {
    localStorage.removeItem("fg_token"); localStorage.removeItem("fg_refresh");
    window.location.replace("/login.html");
    throw new Error("Your session expired. Please sign in again.");
  }
  if (!response.ok) throw new Error(data.detail || data.message || "Request failed (" + response.status + ")");
  return data;
}
export const api = (path, options = {}) => request(path, options);
export async function loadDashboardData(fallback) {
  const [profile, billing, deviceResponse, media, upiConfig, paymentResponse] = await Promise.all([
    request("/api/profile"), request("/billing/status"), request("/devices"),
    request("/api/media").catch(() => ({ items: [] })),
    request("/payment/upi-config").catch(() => ({ enabled: false, amount: 199900, currency: "INR" })),
    request("/payment/my-utr").catch(() => ({ payments: [] }))
  ]);
  const devices = Array.isArray(deviceResponse.devices) ? deviceResponse.devices : [];
  const raw = devices[0] || null;
  const device = raw ? {
    ...fallback.device,
    id: raw.deviceId, name: raw.deviceName || "Family device", model: raw.deviceModel || raw.model || raw.platform || "Android",
    online: Boolean(raw.online), batteryPercent: raw.batteryPercent,
    lastSync: raw.summary_last_synced_at ? new Date(Number(raw.summary_last_synced_at) * 1000).toISOString() : null,
    lastSeen: raw.lastSeen ? new Date(Number(raw.lastSeen) * 1000).toISOString() : null,
    storageUsedGb: raw.storageUsedBytes == null ? null : Number(raw.storageUsedBytes) / (1024 ** 3),
    storageTotalGb: raw.storageTotalBytes == null ? null : Number(raw.storageTotalBytes) / (1024 ** 3),
    location: raw.location || null,
    permissions: {
      location: Boolean(raw.location_granted), usage: Boolean(raw.usage_granted),
      calls: Boolean(raw.calls_granted), contacts: Boolean(raw.contacts_granted),
      apps: Boolean(raw.apps_sync_enabled), callsSummary: Boolean(raw.calls_contacts_sync_enabled)
    },
    installedApps: Array.isArray(raw.installed_apps) ? raw.installed_apps : [],
    screenTimeMinutes: Number(raw.screen_time_minutes || 0),
    smsStatus: raw.sms_safety_status || "not_enabled"
  } : { id: null, name: "No device connected", model: "Android device", online: false, batteryPercent: null, lastSync: null, lastSeen: null, location: null, permissions: {}, installedApps: [], screenTimeMinutes: null, smsStatus: "not_enabled" };
  const items = Array.isArray(media.items) ? media.items : [];
  const metrics = raw ? {
    ...fallback.metrics,
    callsToday: raw.calls_contacts_sync_enabled ? Number(raw.today_calls_count || 0) : null,
    smsToday: raw.calls_contacts_sync_enabled ? Number(raw.sms_today_count || 0) : null,
    talkTimeMinutes: raw.calls_contacts_sync_enabled ? Math.floor(Number(raw.today_calls_duration_sec || 0) / 60) : null,
    contactsCount: raw.calls_contacts_sync_enabled ? Number(raw.contacts_count || 0) : null,
    screenTimeMinutes: raw.apps_sync_enabled ? Number(raw.screen_time_minutes || 0) : null,
    appsCount: raw.apps_sync_enabled ? Number(raw.installed_apps_count ?? raw.installed_apps?.length ?? 0) : null,
    sharedPhotosCount: items.length
  } : { callsToday: null, smsToday: null, talkTimeMinutes: null, contactsCount: null, screenTimeMinutes: null, sharedPhotosCount: items.length, appsCount: null };
  const appUsage = device.installedApps.map((entry, index) => ({
    name: typeof entry === "string" ? entry : (entry?.name || "App"),
    minutes: Number(entry?.minutes || 0), color: ["violet", "blue", "green", "amber"][index % 4]
  }));
  return {
    ...fallback,
    profile: { ...fallback.profile, ...profile, plan: billing.plan || "free", trialDaysRemaining: billing.trial?.active ? Math.ceil((billing.trial.secondsRemaining || 0) / 86400) : 0 },
    device, devices, metrics, appUsage,
    photos: items.map(item => ({
      id: item.id, label: item.filename || "Shared photo", date: item.createdAt ? new Date(Number(item.createdAt) * 1000).toLocaleDateString() : "Synced",
      mimeType: item.mimeType, deviceId: item.deviceId, url: API + "/api/media/" + encodeURIComponent(item.id)
    })),
    location: device.location ? {
      latitude: Number(device.location.latitude), longitude: Number(device.location.longitude),
      label: "Latest shared location", updated: device.location.capturedAt ? new Date(Number(device.location.capturedAt) * 1000).toLocaleString() : "Recently"
    } : null,
    billing, upiConfig, myPayments: Array.isArray(paymentResponse.payments) ? paymentResponse.payments : [], isLiveData: true
  };
}
export async function loadLocationHistory(deviceId) {
  return request("/api/devices/" + encodeURIComponent(deviceId) + "/locations?limit=50");
}
export async function sendRemoteCommand(deviceId, kind, message) {
  return request("/api/devices/" + encodeURIComponent(deviceId) + "/commands", {
    method: "POST", body: JSON.stringify({ kind, message, ttlSeconds: 120 })
  });
}
export async function loadSmsSummary(deviceId) {
  return request("/api/devices/" + encodeURIComponent(deviceId) + "/sms-summary");
}
export async function loadMediaBlob(mediaId) {
  return request("/api/media/" + encodeURIComponent(mediaId));
}

export async function submitUtr(utr) {
  return request("/payment/submit-utr", { method: "POST", body: JSON.stringify({ utr }) });
}
