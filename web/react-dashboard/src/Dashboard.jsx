import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, AppWindow, Battery, Bell, Camera, Check, ChevronDown, Clock3, Cloud,
  Download, Image, MapPin, Menu, MessageSquare, MonitorSmartphone, Phone, RefreshCw,
  ShieldCheck, Smartphone, Users, Wifi, WifiOff, Zap
} from "lucide-react";
import { loadDashboardData } from "./api.js";
import { mockDashboard } from "./mockData.js";

const money = new Intl.NumberFormat("en-IN");
const formatTime = value => value ? new Date(value).toLocaleString() : "Not synced";

function Brand() {
  return <div className="flex items-center gap-3">
    <div className="brand-mark"><ShieldCheck size={22} /></div>
    <div><div className="text-xl font-black leading-none tracking-tight">Prince</div><div className="mt-1 text-[10px] font-semibold tracking-[.24em] text-slate-400">7842374273</div></div>
  </div>;
}
function Panel({ title, subtitle, icon: Icon, action, children, className = "" }) {
  return <section className={"panel " + className}>
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-center gap-3"><span className="panel-icon"><Icon size={18} /></span><div><h2 className="font-bold text-white">{title}</h2>{subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}</div></div>
      {action}
    </div>
    {children}
  </section>;
}
function Metric({ icon: Icon, label, value, note, tone = "teal" }) {
  return <article className="metric-card">
    <div className="flex items-center justify-between"><span className="metric-icon"><Icon size={18} /></span><span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Today</span></div>
    <div className="mt-4 text-2xl font-black tracking-tight text-white">{value}</div>
    <div className="mt-1 text-sm font-semibold text-slate-300">{label}</div>
    <div className="mt-1 text-xs text-slate-500">{note}</div>
  </article>;
}
function SectionTitle({ children, count }) {
  return <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-extrabold text-white">{children}</h2>{count != null && <span className="text-xs text-slate-500">{count} items</span>}</div>;
}

export default function Dashboard() {
  const [data, setData] = useState(mockDashboard);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("Demo data loaded. Connect the Android app to replace sample values.");
  const [tab, setTab] = useState("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareState, setShareState] = useState("Ready to request");
  const [remoteState, setRemoteState] = useState("No remote action sent");

  const refresh = async () => {
    setSyncing(true);
    const result = await loadDashboardData(mockDashboard);
    setData(result);
    setNotice(result === mockDashboard ? "Showing sample dashboard data." : "Dashboard data refreshed.");
    setSyncing(false);
    setLoading(false);
  };
  useEffect(() => { refresh(); }, []);
  const d = data.device;
  const m = data.metrics;
  const nav = ["Overview", "Devices", "Activity", "Photos", "Family", "Premium"];
  const storagePct = Math.min(100, Math.round((d.storageUsedGb / d.storageTotalGb) * 100));
  const mapUrl = "https://www.google.com/maps/search/?api=1&query=" + data.location.latitude + "," + data.location.longitude;

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "princecircle-dashboard-export.json"; a.click();
    URL.revokeObjectURL(url);
    setNotice("Dashboard JSON export created.");
  };
  const requestShare = () => {
    setShareState("Request queued — waiting for the paired device to accept its screen-sharing session.");
    setNotice("A 1-minute screen-sharing request was queued in this dashboard preview.");
  };
  const sendRemoteAction = action => {
    setRemoteState(action + " · request queued");
    setNotice(action + " request added to the demo action queue.");
  };

  if (loading) return <main className="grid min-h-screen place-items-center text-slate-300"><div className="text-center"><div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-2 border-teal-300 border-t-transparent" />Loading PrinceCircle…</div></main>;

  return <div className="min-h-screen">
    <aside className={"sidebar " + (menuOpen ? "sidebar-open" : "")}>
      <div className="mb-10 flex items-center justify-between"><Brand /><button className="icon-button lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu">×</button></div>
      <p className="nav-label">WORKSPACE</p>
      <nav className="mt-3 space-y-1">{nav.map((item, index) => <button key={item} onClick={() => { setTab(item); setMenuOpen(false); }} className={"nav-item " + (tab === item ? "nav-active" : "")}><span>{[<Activity size={17}/>,<Smartphone size={17}/>,<Clock3 size={17}/>,<Image size={17}/>,<Users size={17}/>,<Zap size={17}/>][index]}</span>{item}</button>)}</nav>
      <div className="mt-10 rounded-2xl border border-slate-700/70 bg-slate-900/70 p-4"><div className="flex items-center gap-2 text-sm font-bold text-teal-200"><ShieldCheck size={16}/>Family protection</div><p className="mt-2 text-xs leading-5 text-slate-400">One place for connected device status, family reports and sharing controls.</p></div>
      <div className="mt-auto pt-8"><div className="flex items-center gap-3 border-t border-slate-800 pt-5"><div className="avatar">P</div><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{data.profile.name}</p><p className="text-xs text-slate-500">{data.profile.email}</p></div></div></div>
    </aside>

    <main className="main-content">
      <header className="topbar"><div className="flex items-center gap-3"><button className="icon-button lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={19}/></button><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-teal-300">Family safety workspace</p><h1 className="mt-1 text-xl font-black text-white">{tab}</h1></div></div><div className="flex items-center gap-2"><span className="hidden text-xs text-slate-500 sm:block">{data.profile.email}</span><button className="icon-button" aria-label="Notifications"><Bell size={18}/></button><button className="primary-button" onClick={refresh} disabled={syncing}><RefreshCw size={16} className={syncing ? "animate-spin" : ""}/>{syncing ? "Syncing" : "Sync Now"}</button></div></header>

      <div className="page-wrap">
        <section className="hero-card">
          <div className="relative z-10 max-w-2xl"><div className="inline-flex items-center gap-2 rounded-full border border-teal-300/20 bg-teal-300/10 px-3 py-1 text-xs font-semibold text-teal-200"><span className="status-dot"/> FAMILY DEVICE OVERVIEW</div><h2 className="mt-4 text-3xl font-black leading-tight text-white sm:text-4xl">Stay connected.<br/><span className="gradient-text">Keep family in view.</span></h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">A clear view of device status, shared family updates and daily activity summaries.</p></div>
          <div className="hero-device"><div className="hero-orbit"><Smartphone size={44}/></div><div className="mt-3 text-center"><p className="font-bold text-white">{d.name}</p><p className="text-xs text-slate-400">{d.model}</p></div></div>
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={Phone} label="Calls today" value={m.callsToday} note="Activity count summary"/>
          <Metric icon={MessageSquare} label="SMS today" value={m.smsToday} note="Count summary only"/>
          <Metric icon={Clock3} label="Total talk time" value={m.talkTimeMinutes + " min"} note="Today's total duration"/>
          <Metric icon={Users} label="Family contacts" value={m.contactsCount} note="Contacts available on device"/>
        </section>

        {tab === "Overview" && <>
          <div className="mt-6 grid gap-4 xl:grid-cols-3">
            <Panel title="Device status" subtitle="Latest device heartbeat" icon={MonitorSmartphone} className="xl:col-span-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-950/60 p-4"><div className="flex items-center justify-between"><span className="text-sm text-slate-400">Connection</span>{d.online ? <span className="status-pill online"><Wifi size={13}/>Online</span> : <span className="status-pill offline"><WifiOff size={13}/>Offline</span>}</div><p className="mt-3 text-lg font-bold text-white">{d.name}</p><p className="text-xs text-slate-500">{d.model}</p><p className="mt-3 text-xs text-slate-500">Last sync · {formatTime(d.lastSync)}</p></div>
                <div className="rounded-xl bg-slate-950/60 p-4"><div className="flex items-center justify-between text-sm text-slate-400"><span className="flex items-center gap-2"><Battery size={15}/>Battery</span><b className="text-white">{d.batteryPercent}%</b></div><div className="progress-track mt-3"><div className="progress-fill" style={{width: d.batteryPercent + "%"}}/></div><div className="mt-5 flex justify-between text-sm"><span className="text-slate-400">Storage</span><b className="text-white">{d.storageUsedGb} / {d.storageTotalGb} GB</b></div><div className="progress-track mt-3"><div className="progress-fill storage-fill" style={{width: storagePct + "%"}}/></div></div>
              </div>
            </Panel>
            <Panel title="Quick actions" subtitle="Dashboard controls" icon={Zap}>
              <div className="grid grid-cols-2 gap-2"><button className="action-tile" onClick={refresh}><RefreshCw size={18}/>Sync now</button><button className="action-tile" onClick={exportData}><Download size={18}/>Export data</button><button className="action-tile" onClick={() => sendRemoteAction("Ring device")}><Bell size={18}/>Ring device</button><button className="action-tile" onClick={() => sendRemoteAction("Request check-in")}><ShieldCheck size={18}/>Check-in</button></div><p className="mt-3 text-xs text-slate-500">{remoteState}</p>
            </Panel>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Panel title="App & social overview" subtitle="Daily screen-time by app category" icon={AppWindow}><div className="mb-4 flex items-end justify-between"><div><p className="text-3xl font-black text-white">{Math.floor(m.screenTimeMinutes / 60)}h {m.screenTimeMinutes % 60}m</p><p className="text-xs text-slate-500">Total screen time today</p></div><span className="rounded-lg bg-violet-400/10 px-3 py-2 text-xs font-bold text-violet-200">{m.appsCount} apps</span></div><div className="space-y-4">{data.appUsage.map(app => <div key={app.name}><div className="mb-2 flex justify-between text-sm"><span className="text-slate-300">{app.name}</span><span className="text-slate-500">{app.minutes} min</span></div><div className="progress-track"><div className={"progress-fill " + app.color} style={{width: Math.min(100, app.minutes / Math.max(1,m.screenTimeMinutes) * 100) + "%"}}/></div></div>)}</div></Panel>
            <Panel title="Family location" subtitle={"Last update · " + data.location.updated} icon={MapPin} action={<a className="text-xs font-bold text-teal-300 hover:text-teal-200" href={mapUrl} target="_blank" rel="noreferrer">Open map ↗</a>}><div className="map-preview"><div className="map-grid"/><div className="map-pin"><MapPin size={22}/></div><div className="map-caption"><p className="font-bold text-white">{data.location.label}</p><p className="text-xs text-slate-400">{data.location.latitude.toFixed(4)}, {data.location.longitude.toFixed(4)}</p></div></div></Panel>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Panel title="Shared photos" subtitle="Latest synced gallery items" icon={Camera} action={<button className="text-xs font-bold text-teal-300" onClick={() => setTab("Photos")}>View gallery →</button>}><div className="grid grid-cols-2 gap-2">{data.photos.slice(0,4).map(photo => <div key={photo.id} className={"photo-tile bg-gradient-to-br " + photo.tone}><Image size={22}/><span>{photo.label}</span></div>)}</div><p className="mt-3 text-xs text-slate-500">{money.format(m.sharedPhotosCount)} shared photos</p></Panel>
            <Panel title="Family contacts" subtitle="Trusted contacts overview" icon={Users}><div className="space-y-3">{data.contacts.map(person => <div key={person.name} className="flex items-center gap-3"><div className="avatar">{person.initials}</div><div><p className="text-sm font-semibold text-white">{person.name}</p><p className="text-xs text-slate-500">{person.relation}</p></div><Check className="ml-auto text-teal-300" size={16}/></div>)}</div><p className="mt-3 text-xs text-slate-500">Directory preview uses sample entries.</p></Panel>
            <Panel title="Recent activity" subtitle="Latest device updates" icon={Activity}><div className="space-y-4">{data.activity.map((item,index) => <div key={item.title} className="flex gap-3"><span className="activity-marker">{index+1}</span><div><p className="text-sm font-semibold text-white">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.detail}</p><p className="mt-1 text-[11px] text-teal-300">{item.time}</p></div></div>)}</div></Panel>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Panel title="Screen sharing" subtitle="Premium · one 1-minute session per day" icon={MonitorSmartphone}><div className="rounded-xl border border-slate-700 bg-slate-950/50 p-4"><div className="flex items-center justify-between"><span className="text-sm text-slate-300">Daily session allowance</span><span className="status-pill online">1 min / day</span></div><p className="mt-3 text-sm text-slate-400">{shareState}</p><button className="primary-button mt-4" onClick={requestShare}><MonitorSmartphone size={16}/>Request 1-minute screen share</button><p className="mt-2 text-[11px] text-slate-500">The paired device must accept the session before its screen is streamed.</p></div></Panel>
            <Panel title="Family safety status" subtitle="Sharing and device readiness" icon={ShieldCheck}><div className="space-y-3 text-sm">{[["Device connection",d.online?"Online":"Offline"],["Battery report",d.batteryPercent+"%"],["Photo library",m.sharedPhotosCount+" shared items"],["Last check-in",formatTime(d.lastSeen)]].map(([k,v])=><div className="flex justify-between border-b border-slate-800 pb-2" key={k}><span className="text-slate-400">{k}</span><b className="text-white">{v}</b></div>)}</div></Panel>
          </div>
        </>}
        {tab === "Devices" && <div className="mt-6 grid gap-4 lg:grid-cols-2"><Panel title="Connected device" icon={Smartphone}><p className="text-xl font-black text-white">{d.name}</p><p className="mt-1 text-sm text-slate-400">{d.model}</p><p className="mt-4 text-sm text-slate-300">{d.online ? "Online" : "Offline"} · Battery {d.batteryPercent}%</p><p className="mt-2 text-xs text-slate-500">Last sync: {formatTime(d.lastSync)}</p></Panel><Panel title="Storage" icon={Cloud}><p className="text-3xl font-black text-white">{d.storageUsedGb} GB <span className="text-sm text-slate-500">of {d.storageTotalGb} GB</span></p><div className="progress-track mt-4"><div className="progress-fill storage-fill" style={{width:storagePct+"%"}}/></div></Panel></div>}
        {tab === "Activity" && <Panel title="Activity timeline" subtitle="Recent shared device summaries" icon={Activity} className="mt-6">{data.activity.map((item,index)=><div className="flex gap-4 border-b border-slate-800 py-4" key={item.title}><span className="activity-marker">{index+1}</span><div><b className="text-white">{item.title}</b><p className="mt-1 text-sm text-slate-400">{item.detail}</p><p className="mt-1 text-xs text-teal-300">{item.time}</p></div></div>)}</Panel>}
        {tab === "Photos" && <Panel title="Shared photo gallery" subtitle="Media items available in this account" icon={Image} className="mt-6"><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{data.photos.map(photo=><div className={"photo-tile aspect-square bg-gradient-to-br " + photo.tone} key={photo.id}><Image size={28}/><span>{photo.label}</span><small>{photo.date}</small></div>)}</div><p className="mt-4 text-xs text-slate-500">Gallery preview is populated from shared-media records or demo data.</p></Panel>}
        {tab === "Family" && <div className="mt-6 grid gap-4 md:grid-cols-2"><Panel title="Trusted contacts" icon={Users}>{data.contacts.map(p=><div className="flex items-center gap-3 border-b border-slate-800 py-3" key={p.name}><div className="avatar">{p.initials}</div><div><b className="text-white">{p.name}</b><p className="text-xs text-slate-500">{p.relation}</p></div></div>)}</Panel><Panel title="Family activity summary" icon={Activity}><p className="text-3xl font-black text-white">{m.callsToday + m.smsToday}</p><p className="text-sm text-slate-400">Calls and SMS activity events today</p></Panel></div>}
        {tab === "Premium" && <div className="mt-6 grid gap-4 lg:grid-cols-2"><Panel title="PrinceCircle Premium" subtitle="Monthly family plan" icon={Zap}><p className="text-4xl font-black text-white">₹1,999<span className="text-base font-semibold text-slate-400"> / month</span></p><span className="mt-4 inline-flex rounded-full bg-teal-300/10 px-3 py-1 text-xs font-bold text-teal-200">3-day free trial</span><ul className="mt-5 space-y-3 text-sm text-slate-300"><li>✓ Family device dashboard</li><li>✓ Daily reports and shared photo gallery</li><li>✓ One 1-minute screen-sharing session per day</li><li>✓ Device status and family activity summaries</li></ul></Panel><Panel title="Plan status" icon={ShieldCheck}><p className="text-xl font-bold text-white">{data.profile.plan}</p><p className="mt-2 text-sm text-slate-400">{data.profile.trialDaysRemaining} trial days remaining in demo data.</p></Panel></div>}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 py-6 text-xs text-slate-500"><span>© {new Date().getFullYear()} PrinceCircle · Prince · 7842374273</span><span className="flex items-center gap-2"><span className="status-dot"/>{notice}</span><button onClick={exportData} className="font-bold text-teal-300">Export JSON</button></footer>
      </div>
    </main>
  </div>;
}
