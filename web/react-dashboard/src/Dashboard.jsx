import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AppWindow, Battery, Camera, Clock3, Download, Image as ImageIcon, MapPin, Menu, MessageSquare, Phone, RefreshCw, ShieldCheck, Smartphone, Users, Wifi, Crown, Radio, Settings2 } from "lucide-react";
import { api } from "./api.js";

const mock = {
  profile: { name: "Prince", email: "Signed-in account" },
  devices: [{ deviceId: "demo-device", deviceName: "PrinceCircle Android", platform: "Android", online: false, batteryPercent: null, storageUsedBytes: null, summary_last_synced_at: null, today_calls_count: 0, sms_today_count: 0, today_calls_duration_sec: 0, contacts_count: 0, screen_time_minutes: 0, installed_apps: [], apps_sync_enabled: false, calls_contacts_sync_enabled: false, location_granted: false }],
  media: { items: [] }
};
const nav = [
  ["Overview", Activity], ["Devices", Smartphone], ["Calls & SMS", Phone], ["Contacts", Users],
  ["App Usage", AppWindow], ["Location", MapPin], ["Photo Gallery", ImageIcon], ["Live Sharing", Radio], ["Privacy", ShieldCheck]
];
const fmt = value => value == null ? "Not reported" : new Date(Number(value) * (Number(value) < 1e12 ? 1000 : 1)).toLocaleString();
const bytes = n => n == null ? "Not reported" : (Number(n) / 1024 ** 3).toFixed(1) + " GB";
function Panel({ title, icon: Icon, children, className="" }) {
  return <section className={"rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl shadow-black/10 "+className}>
    <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-100"><Icon className="h-4 w-4 text-teal-300"/>{title}</h2>{children}
  </section>;
}
function Metric({ label, value, detail, icon: Icon=Activity }) {
  return <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
    <div className="flex items-center justify-between text-slate-400"><span className="text-xs">{label}</span><Icon className="h-4 w-4 text-teal-300"/></div>
    <div className="mt-2 text-2xl font-black text-white">{value}</div>{detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
  </div>;
}
function Empty({ children }) { return <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">{children}</p>; }

export default function Dashboard() {
  const [profile,setProfile]=useState(null),[devices,setDevices]=useState([]),[media,setMedia]=useState({items:[]});
  const [selectedId,setSelectedId]=useState(""),[tab,setTab]=useState("Overview"),[loading,setLoading]=useState(true);
  const [syncing,setSyncing]=useState(false),[demo,setDemo]=useState(false),[error,setError]=useState("");
  const load=useCallback(async()=>{
    setError("");setSyncing(true);
    try {
      const [p,d,m]=await Promise.all([api("/api/profile"),api("/devices"),api("/api/media").catch(()=>({items:[]}))]);
      const rows=d.devices||[];setProfile(p);setDevices(rows);setMedia(m);setDemo(false);
      setSelectedId(old=>rows.some(x=>x.deviceId===old)?old:(rows[0]?.deviceId||""));
    } catch(e) {
      setProfile(mock.profile);setDevices(mock.devices);setMedia(mock.media);setSelectedId("demo-device");setDemo(true);setError("Live account data is not connected in this preview. Showing clearly labelled sample data.");
    } finally {setLoading(false);setSyncing(false);}
  },[]);
  useEffect(()=>{load()},[load]);
  const device=useMemo(()=>devices.find(x=>x.deviceId===selectedId)||null,[devices,selectedId]);
  const items=Array.isArray(media?.items)?media.items:[];
  const allowedCalls=device?.calls_contacts_sync_enabled===true;
  const allowedApps=device?.apps_sync_enabled===true;
  const location=device?.location_granted===true?device?.location:null;
  const exportData=()=>{const blob=new Blob([JSON.stringify({product:"PrinceCircle",exportedAt:new Date().toISOString(),profile,devices,media},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="princecircle-export.json";a.click();URL.revokeObjectURL(url)};
  if(loading)return <main className="min-h-screen p-8 text-slate-200">Loading PrinceCircle…</main>;
  return <main className="min-h-screen bg-[#071426] text-slate-100">
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-[#09182b]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 md:px-8">
        <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-yellow-600 text-slate-950"><Crown className="h-6 w-6"/></div><div><div className="text-lg font-black tracking-wide">PRINCE</div><div className="text-[11px] tracking-[.18em] text-teal-300">7842374273</div></div></div>
        <div className="hidden text-right sm:block"><div className="text-sm font-semibold">{profile?.name||profile?.email||"Account"}</div><div className="text-xs text-slate-500">Family Safety Workspace</div></div>
        <div className="flex gap-2"><button onClick={load} disabled={syncing} className="flex items-center gap-2 rounded-xl bg-teal-300 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"><RefreshCw className={"h-4 w-4 "+(syncing?"animate-spin":"")}/><span className="hidden sm:inline">Sync Now</span></button><button onClick={exportData} className="rounded-xl border border-slate-700 p-2 text-slate-300" aria-label="Export data"><Download className="h-4 w-4"/></button></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1500px] gap-5 px-4 py-6 md:grid-cols-[220px_minmax(0,1fr)] md:px-8">
      <aside className="h-fit rounded-2xl border border-slate-800 bg-slate-900 p-3 md:sticky md:top-24">
        <p className="px-3 py-2 text-[10px] font-bold tracking-[.2em] text-slate-500">WORKSPACE</p>
        <nav className="grid grid-cols-2 gap-1 md:grid-cols-1">{nav.map(([name,Icon])=><button key={name} onClick={()=>setTab(name)} className={"flex items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-semibold "+(tab===name?"bg-teal-300/15 text-teal-200":"text-slate-400 hover:bg-slate-800 hover:text-white")}><Icon className="h-4 w-4"/>{name}</button>)}</nav>
        <div className="mt-4 rounded-xl bg-slate-950 p-3"><div className="flex items-center gap-2 text-xs font-bold text-teal-200"><ShieldCheck className="h-4 w-4"/>Privacy first</div><p className="mt-2 text-[11px] leading-5 text-slate-500">Only information shared by a device with the required consent is displayed.</p></div>
      </aside>
      <section className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold tracking-[.22em] text-teal-300">PRINCE FAMILY SAFETY</p><h1 className="mt-1 text-2xl font-black md:text-3xl">{tab}</h1><p className="mt-1 text-xs text-slate-500">Device overview, consented data and user-started sharing</p></div>{devices.length>1&&<select value={selectedId} onChange={e=>setSelectedId(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-xs">{devices.map(d=><option key={d.deviceId} value={d.deviceId}>{d.deviceName}</option>)}</select>}</div>
        {demo&&<div className="rounded-xl border border-amber-700/50 bg-amber-950/40 p-3 text-xs text-amber-200">DEMO PREVIEW · No live device data is being shown.</div>}
        {error&&<div role="status" className="rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs text-slate-400">{error}</div>}
        {tab==="Overview"&&<>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Device status" value={device?.online?"Online":"Offline"} detail={device?.deviceName||"No device connected"} icon={Wifi}/>
            <Metric label="Battery" value={device?.batteryPercent==null?"—":device.batteryPercent+"%"} icon={Battery}/>
            <Metric label="Storage used" value={bytes(device?.storageUsedBytes)} icon={Smartphone}/>
            <Metric label="Last sync" value={device?.summary_last_synced_at?fmt(device.summary_last_synced_at):"—"} detail="Device report" icon={Clock3}/>
          </div>
          <div className="grid gap-4 xl:grid-cols-2"><Panel title="Calls & communication" icon={Phone}><div className="grid grid-cols-2 gap-3"><Metric label="Calls today" value={allowedCalls?(device?.today_calls_count??0):"—"}/><Metric label="SMS count" value={allowedCalls?(device?.sms_today_count??0):"—"}/><Metric label="Talk time" value={allowedCalls?Math.round((device?.today_calls_duration_sec||0)/60)+" min":"—"}/><Metric label="Contacts" value={allowedCalls?(device?.contacts_count??0):"—"}/></div><p className="mt-3 text-[11px] text-slate-500">Counts and duration only; call audio and message contents are not collected.</p></Panel>
          <Panel title="Location status" icon={MapPin}>{location?<><p className="text-sm text-teal-200">Owner-enabled location available</p><p className="mt-2 text-xs text-slate-400">{location.latitude}, {location.longitude}</p><a className="mt-3 inline-block text-xs text-teal-300 underline" href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(location.latitude+","+location.longitude)} target="_blank" rel="noreferrer">Open in Google Maps</a></>:<Empty>Location is not currently shared by this device.</Empty>}</Panel></div>
        </>}
        {tab==="Devices"&&<Panel title="Registered device status" icon={Smartphone}>{device?<div className="grid gap-3 sm:grid-cols-2"><Metric label="Model / device" value={device.deviceName||"Android device"}/><Metric label="Connection" value={device.online?"Online":"Offline"}/><Metric label="Battery" value={device.batteryPercent==null?"Not reported":device.batteryPercent+"%"}/><Metric label="Storage" value={bytes(device.storageUsedBytes)}/><Metric label="Last sync" value={fmt(device.summary_last_synced_at)}/><Metric label="Platform" value={device.platform||"Android"}/></div>:<Empty>No registered device yet.</Empty>}</Panel>}
        {tab==="Calls & SMS"&&<Panel title="Communication summary" icon={MessageSquare}>{allowedCalls?<div className="grid gap-3 sm:grid-cols-3"><Metric label="Calls today" value={device?.today_calls_count??0}/><Metric label="SMS count" value={device?.sms_today_count??0}/><Metric label="Total talk time" value={Math.round((device?.today_calls_duration_sec||0)/60)+" min"}/></div>:<Empty>Call and SMS summary is hidden until the device owner enables the relevant summary permission and consent. Audio recordings and message contents are not provided.</Empty>}</Panel>}
        {tab==="Contacts"&&<Panel title="Contacts summary" icon={Users}>{allowedCalls?<Metric label="Contacts count" value={device?.contacts_count??0} detail="Names and phone numbers are not exposed"/>:<Empty>Contacts summary is not shared.</Empty>}</Panel>}
        {tab==="App Usage"&&<Panel title="Installed apps & screen time" icon={AppWindow}>{allowedApps?<><Metric label="Screen time today" value={(device?.screen_time_minutes??0)+" min"}/><div className="mt-4 space-y-2">{(device?.installed_apps||[]).map((a,i)=><div key={i} className="rounded-lg bg-slate-950 p-3 text-xs">{typeof a==="string"?a:a.name||"App"}</div>)}</div></>:<Empty>App list and usage are hidden until the device owner grants Usage Access and enables app-summary sync.</Empty>}</Panel>}
        {tab==="Location"&&<Panel title="GPS live status & location history" icon={MapPin}>{location?<><p className="text-sm text-teal-200">Location sharing is active</p><p className="mt-2 text-xs text-slate-400">Last update: {fmt(location.capturedAt)}</p><a className="mt-3 inline-block text-xs text-teal-300 underline" href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(location.latitude+","+location.longitude)} target="_blank" rel="noreferrer">View shared location</a></>:<Empty>No location history is available. The device owner must enable and start sharing.</Empty>}</Panel>}
        {tab==="Photo Gallery"&&<Panel title="Shared photo library" icon={ImageIcon}><p className="mb-3 text-xs text-slate-400">Photos appear here only after the device owner grants media access and enables the disclosed gallery backup. New photos can sync while that setting remains enabled.</p>{items.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{items.map((item,i)=><figure key={item.id||i} className="overflow-hidden rounded-xl bg-slate-950"><img src={item.url||item.thumbnailUrl} alt={item.filename||"Shared photo"} className="aspect-square w-full object-cover"/><figcaption className="truncate p-2 text-[11px] text-slate-400">{item.filename||"Shared photo"}</figcaption></figure>)}</div>:<Empty>No shared photos have been uploaded to this account.</Empty>}</Panel>}
        {tab==="Live Sharing"&&<Panel title="User-started screen / camera session" icon={Radio}><div className="rounded-xl border border-teal-900 bg-teal-950/30 p-4"><p className="text-sm font-semibold text-teal-200">Live viewer</p><p className="mt-2 text-xs leading-5 text-slate-400">The phone owner must start a visible sharing session and approve Android's system confirmation. The dashboard can view only an active session; it cannot silently start screen or camera capture.</p><a href="/dashboard.html#live-sharing" className="mt-4 inline-flex rounded-lg bg-teal-300 px-4 py-2 text-xs font-bold text-slate-950">Open live sharing controls</a></div></Panel>}
        {tab==="Privacy"&&<Panel title="Consent & privacy status" icon={Settings2}><div className="space-y-3 text-xs text-slate-300">{[["Location",device?.location_granted],["App summary",device?.apps_sync_enabled],["Calls & contacts summary",device?.calls_contacts_sync_enabled]].map(([label,on])=><div key={label} className="flex justify-between rounded-lg bg-slate-950 p-3"><span>{label}</span><span className={on?"text-teal-300":"text-slate-500"}>{on?"Enabled":"Off / not granted"}</span></div>)}</div><a href="/dashboard.html" className="mt-4 inline-block text-xs text-teal-300 underline">Open full privacy settings</a></Panel>}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4 text-[11px] text-slate-600"><span>PRINCE · 7842374273</span><span>Consent-based family safety · Secure account workspace</span></footer>
      </section>
    </div>
  </main>;
}
