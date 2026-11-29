import React from "react";
import { Battery, MapPin, Smartphone, Clock, Phone, MessageSquare, Users, Image, AppWindow } from "lucide-react";

function Panel({ title, icon: Icon, children }) {
  return <section className="rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-lg">
    <h2 className="mb-4 flex items-center gap-2 font-bold text-white"><Icon className="h-5 w-5 text-teal-300" />{title}</h2>
    {children}
  </section>;
}
function Metric({ label, value, note }) {
  return <div className="rounded-xl border border-slate-700 bg-slate-800 p-4">
    <p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-2xl font-bold text-white">{value}</p>
    {note && <p className="mt-1 text-xs text-slate-400">{note}</p>}
  </div>;
}
export function UsageSummaryCard({ device }) {
  const allowed = device?.calls_contacts_sync_enabled === true;
  return <Panel title="Usage Summary" icon={Phone}>
    {allowed ? <div className="grid grid-cols-2 gap-3">
      <Metric label="Calls today" value={device.today_calls_count ?? 0} />
      <Metric label="SMS safety count" value={device.sms_today_count ?? 0} note="Count only; no message content" />
      <Metric label="Talk time" value={Math.floor((device.today_calls_duration_sec || 0) / 60) + " min"} />
      <Metric label="Contacts" value={device.contacts_count ?? 0} note="Count only; no names or numbers" />
    </div> : <p className="text-sm text-slate-400">Hidden until the device owner enables call/contact summary consent.</p>}
  </Panel>;
}
export function LocationCard({ device }) {
  const location = device?.location_granted === true ? device?.location : null;
  return <Panel title="Location Sharing" icon={MapPin}>
    {location ? <>
      <p className="text-teal-300">User-enabled location is available</p>
      <p className="mt-2 text-sm text-slate-400">{location.capturedAt ? new Date(Number(location.capturedAt) * 1000).toLocaleString() : "Update time unavailable"}</p>
      <a className="mt-3 inline-block text-teal-300 underline" target="_blank" rel="noreferrer"
        href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(location.latitude + "," + location.longitude)}>Open shared location</a>
    </> : <p className="text-sm text-slate-400">No location is displayed unless the device owner has enabled and started sharing.</p>}
  </Panel>;
}
export function AppUsageCard({ device }) {
  const enabled = device?.apps_sync_enabled === true;
  const apps = enabled && Array.isArray(device?.installed_apps) ? device.installed_apps : [];
  return <Panel title="App Usage Summary" icon={AppWindow}>
    {enabled ? <>
      <Metric label="Screen time today" value={(device.screen_time_minutes ?? 0) + " min"} />
      <p className="mt-3 text-sm text-slate-400">{apps.length} shared app entries</p>
      <ul className="mt-2 space-y-1 text-sm text-slate-300">{apps.slice(0, 12).map((item, i) =>
        <li key={i}>{typeof item === "string" ? item : (item?.name || "App")}</li>)}</ul>
    </> : <p className="text-sm text-slate-400">App details are hidden while app-sync consent is OFF.</p>}
  </Panel>;
}
export function SharedPhotosCard({ media }) {
  const items = Array.isArray(media?.items) ? media.items : [];
  return <Panel title="User-selected Photos" icon={Image}>
    <Metric label="Shared items" value={items.length} note="Only explicitly selected and shared media" />
  </Panel>;
}
export function DeviceStatusFooter({ device }) {
  return <footer className="grid gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:grid-cols-3">
    <div className="flex items-center gap-2 text-slate-300"><Smartphone className="text-teal-300" />{device ? "Device registered" : "No device registered"}</div>
    <div className="flex items-center gap-2 text-slate-300"><Battery className="text-teal-300" />Battery: {device?.batteryPercent == null ? "Not reported" : device.batteryPercent + "%"}</div>
    <div className="flex items-center gap-2 text-slate-300"><Clock className="text-teal-300" />Storage: Not reported</div>
  </footer>;
}
