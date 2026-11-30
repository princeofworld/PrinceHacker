export const mockDashboard = {
  profile: { name: "Prince", phone: "7842374273", email: "parent@example.com", plan: "Premium", trialDaysRemaining: 3 },
  device: {
    id: "demo-device-01", name: "Family Android", model: "Android device", online: true,
    batteryPercent: 86, storageUsedGb: 42, storageTotalGb: 128,
    lastSync: new Date().toISOString(), lastSeen: new Date().toISOString()
  },
  metrics: {
    callsToday: 12, smsToday: 8, talkTimeMinutes: 47, contactsCount: 36,
    screenTimeMinutes: 184, sharedPhotosCount: 128, appsCount: 24, locationUpdated: "2 min ago"
  },
  appUsage: [
    { name: "YouTube", minutes: 54, color: "violet" },
    { name: "Chrome", minutes: 38, color: "blue" },
    { name: "WhatsApp", minutes: 32, color: "green" },
    { name: "Learning", minutes: 26, color: "amber" }
  ],
  contacts: [
    { name: "Family contact", relation: "Family", initials: "FC" },
    { name: "Emergency contact", relation: "Trusted contact", initials: "EC" },
    { name: "School contact", relation: "School", initials: "SC" }
  ],
  activity: [
    { title: "Device checked in", detail: "Battery and connection status updated", time: "2 min ago", type: "device" },
    { title: "Location shared", detail: "Family location sharing is active", time: "8 min ago", type: "location" },
    { title: "App usage summary synced", detail: "Daily screen-time summary received", time: "21 min ago", type: "apps" },
    { title: "Photos synced", detail: "New shared media available", time: "43 min ago", type: "photos" }
  ],
  photos: [
    { id: "p1", label: "Recent photo", tone: "from-indigo-500 to-violet-500", date: "Today" },
    { id: "p2", label: "Family moment", tone: "from-amber-400 to-rose-400", date: "Today" },
    { id: "p3", label: "Outdoor", tone: "from-emerald-400 to-teal-600", date: "Yesterday" },
    { id: "p4", label: "Memory", tone: "from-sky-400 to-blue-700", date: "Yesterday" }
  ],
  location: { latitude: 17.385, longitude: 78.4867, label: "Last shared location", updated: "2 min ago" }
};
