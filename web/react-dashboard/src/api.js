const API = window.location.origin;

export async function api(path, options = {}) {
  const token = localStorage.getItem("fg_token") || "";
  const response = await fetch(API + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    localStorage.removeItem("fg_token");
    localStorage.removeItem("fg_refresh");
    throw new Error("Session expired");
  }
  if (!response.ok) throw new Error(data.detail || data.message || "Request failed");
  return data;
}

export async function loadDashboardData(fallback) {
  try {
    const [profile, deviceResponse, media] = await Promise.all([
      api("/api/profile"),
      api("/devices"),
      api("/api/media").catch(() => ({ items: [] }))
    ]);
    const device = deviceResponse.devices?.[0];
    if (!device) return { ...fallback, profile: { ...fallback.profile, ...profile } };
    return {
      ...fallback,
      profile: { ...fallback.profile, ...profile },
      device: {
        ...fallback.device,
        id: device.deviceId,
        name: device.deviceName || fallback.device.name,
        model: device.model || device.platform || fallback.device.model,
        online: Boolean(device.online),
        batteryPercent: device.batteryPercent ?? null,
        lastSync: device.summary_last_synced_at ? new Date(Number(device.summary_last_synced_at) * 1000).toISOString() : fallback.device.lastSync
      },
      metrics: {
        ...fallback.metrics,
        callsToday: device.today_calls_count ?? fallback.metrics.callsToday,
        talkTimeMinutes: Math.floor((device.today_calls_duration_sec || 0) / 60),
        contactsCount: device.contacts_count ?? fallback.metrics.contactsCount,
        screenTimeMinutes: device.screen_time_minutes ?? fallback.metrics.screenTimeMinutes,
        appsCount: Array.isArray(device.installed_apps) ? device.installed_apps.length : fallback.metrics.appsCount,
        sharedPhotosCount: Array.isArray(media.items) ? media.items.length : fallback.metrics.sharedPhotosCount
      },
      photos: Array.isArray(media.items) && media.items.length ? media.items.map((item, index) => ({
        id: item.id || String(index), label: item.name || "Shared photo", tone: "from-sky-500 to-indigo-600", date: "Synced"
      })) : fallback.photos
    };
  } catch {
    return fallback;
  }
}
