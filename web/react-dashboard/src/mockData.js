export const mockDashboard = {
  profile: { name: "Family account", phone: "", email: "", plan: "free", trialDaysRemaining: 0 },
  device: {
    id: null, name: "No device connected", model: "Android device", online: false,
    batteryPercent: null, storageUsedGb: null, storageTotalGb: null,
    lastSync: null, lastSeen: null, location: null, permissions: {},
    installedApps: [], screenTimeMinutes: null, smsStatus: "not_enabled"
  },
  metrics: {
    callsToday: null, smsToday: null, talkTimeMinutes: null, contactsCount: null,
    screenTimeMinutes: null, sharedPhotosCount: 0, appsCount: null, locationUpdated: null
  },
  appUsage: [],
  contacts: [],
  activity: [],
  photos: [],
  location: null,
  upiConfig: { enabled: false, amount: 199900, currency: "INR" },
  myPayments: []
};
