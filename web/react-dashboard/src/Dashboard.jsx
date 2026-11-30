import React, { useEffect, useState } from "react";
import {
  Activity, AppWindow, Battery, Camera, ChevronRight, Clock3, Download, Globe2,
  Image as ImageIcon, MapPin, Menu, Mic, MonitorSmartphone, Phone, RefreshCw,
  ShieldCheck, Smartphone, Users, Wifi, WifiOff, MessageSquare, Zap
} from "lucide-react";
import { loadDashboardData } from "./api.js";
import { mockDashboard } from "./mockData.js";

const fmt = value => value == null ? "—" : value;
function Brand(){return <div className="brand"><div className="brand-crown">♛</div><div><b>Prince</b><small>7842374273</small></div></div>}
function ActionButton({icon:Icon,children,onClick}){return <button className="action-button" onClick={onClick}><Icon size={15}/>{children}</button>}
function Section({title,children}){return <section className="section"><h2 className="section-title">{title}</h2>{children}</section>}
function ListCard({icon:Icon,label,value=0,color="blue",onClick,detail}){return <button className="list-card" onClick={onClick}><span className={"list-icon "+color}><Icon size={25}/></span><span className="list-copy"><b>{fmt(value)}</b><span>{label}</span>{detail&&<small>{detail}</small>}</span><ChevronRight className="chevron" size={20}/></button>}
function MetricCard({icon:Icon,label,value,total,color}){return <article className={"metric-card "+color}><span className="metric-icon"><Icon size={24}/></span><b className="metric-number">{value}</b><span className="metric-label">{label}</span><small>Total: {total ?? value}</small></article>}
export default function Dashboard(){
 const [data,setData]=useState(mockDashboard),[tab,setTab]=useState("Overview"),[syncing,setSyncing]=useState(false),[notice,setNotice]=useState("Sample data · waiting for device sync"),[menu,setMenu]=useState(false),[remote,setRemote]=useState("No remote action queued"),[share,setShare]=useState("Daily allowance: 1 minute");
 const d=data.device,m=data.metrics;
 async function sync(){setSyncing(true);const next=await loadDashboardData(mockDashboard);setData(next);setNotice("Dashboard refreshed · "+new Date().toLocaleTimeString());setSyncing(false)}
 useEffect(()=>{sync()},[]);
 function exportData(){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="princecircle-export.json";a.click();URL.revokeObjectURL(url)}
 function queueRemote(){setRemote("Remote request queued · device must confirm");setNotice("Remote action request queued in preview")}
 function requestShare(){setShare("Request sent · waiting for the paired device to accept");setNotice("Screen-sharing request queued for up to 1 minute")}
 const nav=["Overview","Communication","Surveillance","Devices","Family","Premium"];
 const items=[
  {icon:Phone,label:"Calls Today",value:m.callsToday,color:"purple"},
  {icon:MessageSquare,label:"SMS Today",value:m.smsToday,color:"green"},
  {icon:Users,label:"Contacts",value:m.contactsCount,color:"cyan"},
  {icon:Mic,label:"Call Recordings",value:0,color:"pink",detail:"Call activity summary"},
  {icon:MessageSquare,label:"Social Media",value:0,color:"purple",detail:"Social app activity overview"},
  {icon:Globe2,label:"Browsing History",value:0,color:"blue",detail:"Recent browsing entries"},
  {icon:MapPin,label:"GPS Locations",value:0,color:"orange",detail:"Shared location updates"},
  {icon:ImageIcon,label:"Photos",value:m.sharedPhotosCount,color:"pink",detail:"Shared gallery items"},
  {icon:Activity,label:"Live Recordings",value:0,color:"red",detail:"Family audio feature status"},
  {icon:AppWindow,label:"Installed Apps",value:m.appsCount,color:"green"}
 ];
 return <div className="app-shell">
  <header className="mobile-header"><button className="menu-btn" onClick={()=>setMenu(!menu)}><Menu/></button><Brand/><span className={d.online?"online-dot":"offline-dot"}/></header>
  <aside className={menu?"sidebar open":"sidebar"}><Brand/><p className="nav-caption">FAMILY WORKSPACE</p>{nav.map(n=><button key={n} className={tab===n?"nav-link active":"nav-link"} onClick={()=>{setTab(n);setMenu(false)}}>{n}</button>)}<div className="sidebar-note"><ShieldCheck size={18}/> Family sharing controls</div></aside>
  <main className="main">
   <header className="desktop-header"><div><p className="eyebrow">PRIVACY-FIRST FAMILY DASHBOARD</p><h1>{tab}</h1></div><div className="header-brand"><Brand/><span className={d.online?"online-label":"offline-label"}>{d.online?<Wifi size={14}/>:<WifiOff size={14}/>} {d.online?"Online":"Offline"}</span></div></header>
   <div className="content">
    <section className="device-strip"><div className="device-avatar"><Smartphone size={25}/></div><div className="device-info"><b>{d.name}</b><span>{d.model} · Last sync: {d.lastSync?new Date(d.lastSync).toLocaleString():"Not synced"}</span></div><div className="device-stats"><span><Battery size={16}/>{fmt(d.batteryPercent)}%</span><span><Wifi size={16}/>{d.online?"Online":"Offline"}</span></div></section>
    <div className="action-bar"><ActionButton icon={RefreshCw} onClick={sync}>{syncing?"Syncing…":"Sync Now"}</ActionButton><ActionButton icon={Zap} onClick={queueRemote}>Remote</ActionButton><ActionButton icon={Download} onClick={exportData}>Download</ActionButton></div>
    <div className="notice">{notice}</div>
    {tab==="Overview"&&<section className="welcome-banner"><div className="welcome-copy"><span className="welcome-kicker">YOUR FAMILY SPACE</span><h2>Welcome to PrinceCircle</h2><p>Everything important about your connected family devices, together in one place.</p><div className="welcome-tags"><span><ShieldCheck size={13}/> Family dashboard</span><span><Activity size={13}/> Daily overview</span></div></div><div className="welcome-visual"><div className="welcome-ring"><Smartphone size={35}/></div><span>{d.online?"DEVICE CONNECTED":"DEVICE OFFLINE"}</span></div></section>}
    {tab==="Overview"&&<>
     <div className="metric-grid"><MetricCard icon={Phone} label="CALLS TODAY" value={m.callsToday} total={m.callsToday} color="purple"/><MetricCard icon={MessageSquare} label="SMS TODAY" value={m.smsToday} total={m.smsToday} color="green"/><MetricCard icon={MapPin} label="LOCATIONS TODAY" value={0} total={0} color="cyan"/></div>
     <section className="talk-card"><div className="talk-icon"><Clock3 size={24}/></div><b>{Math.floor(m.talkTimeMinutes/60)}h {m.talkTimeMinutes%60}m</b><span>TOTAL TALK TIME</span><div className="talk-track"/><div className="call-legend"><span>■ In 0</span><span>■ Out 0</span><span>■ Miss 0</span></div></section>
     <Section title="COMMUNICATION"><div className="list-stack">{items.slice(3,6).map(x=><ListCard key={x.label} {...x}/>)}</div></Section>
     <Section title="SURVEILLANCE"><div className="list-stack">{items.slice(6).map(x=><ListCard key={x.label} {...x}/>)}</div></Section>
     <section className="recent-card"><div className="recent-head"><b><MapPin size={19}/> Recent Locations</b><a href={"https://www.google.com/maps/search/?api=1&query="+data.location.latitude+","+data.location.longitude} target="_blank" rel="noreferrer">View All ›</a></div><p>{data.location.label} · {data.location.updated}</p><small>Location is shown only while sharing is enabled on the paired device.</small></section>
     <div className="overview-columns"><section className="overview-panel"><div className="panel-heading"><div><span className="panel-kicker">DAILY DIGITAL HABITS</span><h3>App usage overview</h3></div><AppWindow size={19}/></div><div className="usage-total">{Math.floor(m.screenTimeMinutes/60)}h {m.screenTimeMinutes%60}m <small>screen time today</small></div><div className="usage-list">{data.appUsage.map((app,index)=><div className="usage-item" key={app.name}><div><span>{app.name}</span><b>{app.minutes} min</b></div><i><em style={{width:Math.min(100,app.minutes/Math.max(1,m.screenTimeMinutes)*100)+"%"}}/></i></div>)}</div></section>
      <section className="overview-panel"><div className="panel-heading"><div><span className="panel-kicker">LATEST SHARED MEDIA</span><h3>Recent photos</h3></div><Camera size={19}/></div><div className="mini-gallery">{data.photos.slice(0,4).map((photo,index)=><div className={"mini-photo mini-photo-"+index} key={photo.id}><ImageIcon size={21}/><span>{photo.label}</span></div>)}</div><p className="gallery-footnote">{m.sharedPhotosCount} photos in the shared gallery</p></section></div>
     <section className="screen-card"><div><b><MonitorSmartphone size={20}/> Screen Sharing</b><p>{share}</p><small>Premium · one session per day, maximum 1 minute. Device session status appears here.</small></div><button onClick={requestShare}>Request 1 min</button></section>
    </>}
    {tab==="Communication"&&<><div className="metric-grid"><MetricCard icon={Phone} label="CALLS TODAY" value={m.callsToday} total={m.callsToday} color="purple"/><MetricCard icon={MessageSquare} label="SMS TODAY" value={m.smsToday} total={m.smsToday} color="green"/></div><Section title="COMMUNICATION"><div className="list-stack">{items.slice(0,6).map(x=><ListCard key={x.label} {...x}/>)}</div></Section></>}
    {tab==="Surveillance"&&<Section title="SHARED DEVICE SUMMARIES"><div className="list-stack">{items.slice(5).map(x=><ListCard key={x.label} {...x}/>)}</div></Section>}
    {tab==="Devices"&&<><Section title="DEVICE STATUS"><div className="device-detail"><b>{d.name}</b><p>{d.model}</p><p>Battery: {fmt(d.batteryPercent)}%</p><p>Storage: {d.storageUsedGb} / {d.storageTotalGb} GB</p><p>Last sync: {d.lastSync?new Date(d.lastSync).toLocaleString():"Not synced"}</p></div></Section><Section title="APP USAGE"><div className="list-stack">{data.appUsage.map(a=><div className="simple-row" key={a.name}><span>{a.name}</span><b>{a.minutes} min</b></div>)}</div></Section></>}
    {tab==="Family"&&<Section title="FAMILY CONTACTS"><div className="list-stack">{data.contacts.map(c=><div className="simple-row" key={c.name}><span>{c.name} · {c.relation}</span><b>{c.initials}</b></div>)}</div></Section>}
    {tab==="Premium"&&<section className="premium-card"><span className="premium-pill">3-DAY FREE TRIAL</span><h2>PrinceCircle Premium</h2><b className="price">₹1,999 <small>/ month</small></b><p>Family device dashboard, shared reports and premium screen-sharing request allowance.</p><ul><li>One 1-minute screen-sharing session per day</li><li>Device status and daily summaries</li><li>Shared gallery and location updates</li></ul></section>}
    <footer className="footer"><Brand/><span>{notice}</span></footer>
   </div>
  </main>
 </div>
}
