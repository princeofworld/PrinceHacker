import React, { useEffect, useMemo, useState } from "react";
import {
 Activity, AppWindow, Battery, Bell, Camera, CheckCircle2, ChevronRight, Clock3, Cloud,
 Download, FileAudio, Globe2, Image as ImageIcon, MapPin, Menu, Mic, MonitorSmartphone,
 Phone, RefreshCw, Search, ShieldCheck, Smartphone, Users, Wifi, WifiOff, MessageSquare,
 Zap, HardDrive, CircleHelp, X, ExternalLink
} from "lucide-react";
import { api, loadDashboardData, loadLocationHistory, sendRemoteCommand } from "./api.js";
import { mockDashboard } from "./mockData.js";

const stamp = value => value ? new Date(value).toLocaleString() : "Not synced";
const count = value => value == null ? "—" : Number(value).toLocaleString("en-IN");
function Brand(){return <div className="brand"><div className="brand-crown">♛</div><div><b>Prince</b><small>7842374273</small></div></div>}
function ActionButton({icon:Icon,children,onClick,disabled}){return <button className="action-button" onClick={onClick} disabled={disabled}><Icon size={15}/>{children}</button>}
function Section({title,subtitle,children}){return <section className="section"><div className="section-heading"><h2 className="section-title">{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{children}</section>}
function MetricCard({icon:Icon,label,value,total,color}){return <article className={"metric-card "+color}><span className="metric-icon"><Icon size={23}/></span><b className="metric-number">{value}</b><span className="metric-label">{label}</span>{total!=null&&<small>Total: {total}</small>}</article>}
function ListCard({icon:Icon,label,value=0,color="blue",detail,onClick}){return <button className="list-card" onClick={onClick} disabled={!onClick}><span className={"list-icon "+color}><Icon size={24}/></span><span className="list-copy"><b>{value}</b><span>{label}</span>{detail&&<small>{detail}</small>}</span><ChevronRight className="chevron" size={20}/></button>}
function EmptyState({icon:Icon,title,body}){return <div className="empty-state"><span><Icon size={22}/></span><b>{title}</b><p>{body}</p></div>}
function Panel({title,icon:Icon,children}){return <section className="overview-panel"><div className="panel-heading"><h3><Icon size={18}/>{title}</h3></div>{children}</section>}
export default function Dashboard(){
 const [data,setData]=useState(mockDashboard),[tab,setTab]=useState("Overview"),[syncing,setSyncing]=useState(false),[notice,setNotice]=useState("Demo dashboard · connect a device to see live updates"),[menu,setMenu]=useState(false),[history,setHistory]=useState([]),[historyLoading,setHistoryLoading]=useState(false),[query,setQuery]=useState(""),[remoteBusy,setRemoteBusy]=useState(false),[share,setShare]=useState("No active screen-sharing session"),[selectedPhoto,setSelectedPhoto]=useState(null),[error,setError]=useState("");
 const d=data.device,m=data.metrics;
 async function sync(){
  setSyncing(true);setError("");
  try{const next=await loadDashboardData(mockDashboard);setData(next);setNotice(next.isLiveData?"Live account data updated · "+new Date().toLocaleTimeString():"Showing sample dashboard data");}
  catch(e){setError(e.message);setNotice("Showing sample data · "+e.message)}
  finally{setSyncing(false)}
 }
 useEffect(()=>{sync()},[]);
 useEffect(()=>{
  let active=true;const created=[];
  Promise.all(data.photos.filter(p=>p.id&&p.url).map(async p=>{
   try{const blob=await api("/api/media/"+encodeURIComponent(p.id));const url=URL.createObjectURL(blob);created.push(url);return [p.id,url]}catch{return null}
  })).then(rows=>{if(active)setPhotoUrls(Object.fromEntries(rows.filter(Boolean)))});
  return ()=>{active=false;created.forEach(url=>URL.revokeObjectURL(url))};
 },[data.photos]);
 const nav=[["Overview",Activity],["Communication",Phone],["Surveillance",MapPin],["Photos",ImageIcon],["Apps",AppWindow],["Family",Users],["Premium",Zap]];
 const apps=useMemo(()=>data.appUsage.filter(a=>a.name.toLowerCase().includes(query.toLowerCase())),[data.appUsage,query]);
 async function exportData(){const payload={exportedAt:new Date().toISOString(),profile:data.profile,devices:data.devices||[data.device],metrics:data.metrics,appUsage:data.appUsage,photos:data.photos,activity:data.activity};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="princecircle-family-report.json";a.click();URL.revokeObjectURL(url);setNotice("Your dashboard report has been exported.")}
 async function remoteAction(kind){if(!d.id||!data.isLiveData){setNotice("Connect a paired device to send remote actions.");return}setRemoteBusy(true);try{const result=await sendRemoteCommand(d.id,kind,kind==="ring"?"Please check in with your family":"Family alert");setNotice("Remote "+kind+" request sent · "+result.status)}catch(e){setError(e.message)}finally{setRemoteBusy(false)}}
 async function getHistory(){if(!d.id||!data.isLiveData){setHistory([]);return}setHistoryLoading(true);try{const result=await loadLocationHistory(d.id);setHistory(result.locations||[])}catch(e){setError(e.message);setHistory([])}finally{setHistoryLoading(false)}}
 function go(name){setTab(name);setMenu(false);if(name==="Surveillance")getHistory()}
 const mapUrl=d.location?"https://www.google.com/maps/search/?api=1&query="+d.location.latitude+","+d.location.longitude:"#";
 const deviceStatus=d.online?"Online":"Offline";
 const itemDefs=[
  {icon:Phone,label:"Call Summary",value:m.callsToday==null?"—":count(m.callsToday),color:"purple",detail:"Daily call count summary",tab:"Communication"},
  {icon:MessageSquare,label:"SMS Safety Summary",value:m.smsToday==null?"—":count(m.smsToday),color:"green",detail:"Daily SMS count and safety status",tab:"Communication"},
  {icon:Users,label:"Contacts",value:m.contactsCount==null?"—":count(m.contactsCount),color:"cyan",detail:"Saved contacts count",tab:"Family"},
  {icon:FileAudio,label:"Call Recordings",value:"Not available",color:"pink",detail:"No call-audio archive is connected",tab:"Communication"},
  {icon:MessageSquare,label:"Social Apps",value:count(d.permissions?.apps?data.appUsage.length:0),color:"purple",detail:"Installed app overview",tab:"Apps"},
  {icon:Globe2,label:"Browsing History",value:"Not connected",color:"blue",detail:"No browser-history feed is configured",tab:"Surveillance"},
  {icon:MapPin,label:"GPS Locations",value:d.location?"Sharing":"No update",color:"orange",detail:"Latest shared location and history",tab:"Surveillance"},
  {icon:ImageIcon,label:"Photos",value:count(m.sharedPhotosCount),color:"pink",detail:"Shared gallery",tab:"Photos"},
  {icon:Mic,label:"Live Audio",value:"Not active",color:"red",detail:"No live audio session",tab:"Surveillance"},
  {icon:AppWindow,label:"Installed Apps",value:m.appsCount==null?"—":count(m.appsCount),color:"green",detail:"App inventory and usage",tab:"Apps"}
 ];
 const photoItems=data.photos;
 return <div className="app-shell">
  <header className="mobile-header"><button className="menu-btn" onClick={()=>setMenu(!menu)} aria-label="Open navigation"><Menu/></button><Brand/><span className={d.online?"online-dot":"offline-dot"}/></header>
  <aside className={menu?"sidebar open":"sidebar"}><Brand/><p className="nav-caption">FAMILY WORKSPACE</p>{nav.map(([n,Icon])=><button key={n} className={tab===n?"nav-link active":"nav-link"} onClick={()=>go(n)}><Icon size={16}/>{n}</button>)}<div className="sidebar-note"><ShieldCheck size={18}/> Family safety overview</div></aside>
  <main className="main">
   <header className="desktop-header"><div><p className="eyebrow">FAMILY SAFETY WORKSPACE</p><h1>{tab}</h1></div><div className="header-brand"><Brand/><span className={d.online?"online-label":"offline-label"}>{d.online?<Wifi size={14}/>:<WifiOff size={14}/>} {deviceStatus}</span></div></header>
   <div className="content">
    <section className="device-strip"><div className="device-avatar"><Smartphone size={25}/></div><div className="device-info"><b>{d.name}</b><span>{d.model} · Last sync: {stamp(d.lastSync)}</span></div><div className="device-stats"><span><Battery size={16}/>{d.batteryPercent==null?"—":d.batteryPercent+"%"}</span><span>{d.online?<Wifi size={16}/>:<WifiOff size={16}/>} {deviceStatus}</span></div></section>
    <div className="action-bar"><ActionButton icon={RefreshCw} onClick={sync} disabled={syncing}>{syncing?"Syncing…":"Sync Now"}</ActionButton><ActionButton icon={Zap} onClick={()=>remoteAction("alert")} disabled={remoteBusy}>Remote Alert</ActionButton><ActionButton icon={Download} onClick={exportData}>Export Data</ActionButton></div>
    <div className="notice" role="status">{error||notice}</div>
    {tab==="Overview"&&<>
     <section className="welcome-banner"><div className="welcome-copy"><span className="welcome-kicker">YOUR FAMILY SPACE</span><h2>Welcome to PrinceCircle</h2><p>Your connected family devices, daily activity and shared updates in one clear view.</p><div className="welcome-tags"><span><ShieldCheck size={13}/> Family dashboard</span><span><Activity size={13}/> Daily overview</span></div></div><div className="welcome-visual"><div className="welcome-ring"><Smartphone size={35}/></div><span>{d.online?"DEVICE CONNECTED":"DEVICE OFFLINE"}</span></div></section>
     <div className="metric-grid"><MetricCard icon={Phone} label="CALLS TODAY" value={count(m.callsToday)} color="purple"/><MetricCard icon={MessageSquare} label="SMS TODAY" value={count(m.smsToday)} color="green"/><MetricCard icon={MapPin} label="LOCATIONS" value={d.location?"1 shared":"—"} color="cyan"/></div>
     <section className="talk-card"><div className="talk-icon"><Clock3 size={24}/></div><b>{m.talkTimeMinutes==null?"—":Math.floor(m.talkTimeMinutes/60)+"h "+m.talkTimeMinutes%60+"m"}</b><span>TOTAL TALK TIME</span><div className="talk-track"/><div className="call-legend"><span>CALL SUMMARY</span><span>{m.callsToday==null?"Not shared":m.callsToday+" calls"}</span></div></section>
     <Section title="COMMUNICATION" subtitle="Daily family communication summaries"><div className="list-stack">{itemDefs.slice(0,4).map(x=><ListCard key={x.label} {...x} onClick={()=>go(x.tab)}/>)}</div></Section>
     <Section title="SURVEILLANCE & SHARING" subtitle="Location and media shared with your family account"><div className="list-stack">{itemDefs.slice(5,9).map(x=><ListCard key={x.label} {...x} onClick={()=>go(x.tab)}/>)}</div></Section>
     <Section title="DEVICE & APPS" subtitle="Connected device and installed app overview"><div className="list-stack">{itemDefs.slice(4,5).concat(itemDefs.slice(9)).map(x=><ListCard key={x.label} {...x} onClick={()=>go(x.tab)}/>)}</div></Section>
     <div className="overview-columns"><Panel title="App usage overview" icon={AppWindow}><div className="usage-total">{m.screenTimeMinutes==null?"—":Math.floor(m.screenTimeMinutes/60)+"h "+m.screenTimeMinutes%60+"m"}<small>Screen time today</small></div>{data.appUsage.slice(0,5).map((app,index)=><div className="usage-item" key={app.name}><div><span>{app.name}</span><b>{app.minutes} min</b></div><i><em style={{width:Math.min(100,app.minutes/Math.max(1,m.screenTimeMinutes||1)*100)+"%"}}/></i></div>)}</Panel>
      <Panel title="Recent family activity" icon={Activity}>{data.activity.map(a=><div className="activity-row" key={a.title}><b>{a.title}</b><span>{a.detail}</span><small>{a.time}</small></div>)}</Panel></div>
     <section className="screen-card"><div><b><MonitorSmartphone size={20}/> Screen Sharing</b><p>{share}</p><small>Premium · daily allowance: one session, maximum 1 minute.</small></div><button onClick={()=>setShare("Screen-sharing session request is ready for the paired device.")}>Request 1 min</button></section>
    </>}
    {tab==="Communication"&&<><Section title="CALLS & SMS" subtitle="Daily aggregate summaries"><div className="metric-grid"><MetricCard icon={Phone} label="CALLS TODAY" value={count(m.callsToday)} color="purple"/><MetricCard icon={MessageSquare} label="SMS TODAY" value={count(m.smsToday)} color="green"/><MetricCard icon={Clock3} label="TALK TIME" value={m.talkTimeMinutes==null?"—":m.talkTimeMinutes+" min"} color="cyan"/></div></Section><Section title="CALL RECORDINGS"><EmptyState icon={FileAudio} title="No call recordings" body="Call recording files are not connected to this dashboard."/></Section><Section title="COMMUNICATION SUMMARY"><div className="device-detail"><p>Contacts saved: <b>{count(m.contactsCount)}</b></p><p>SMS safety status: <b>{d.smsStatus||"Not reported"}</b></p></div></Section></>}
    {tab==="Surveillance"&&<><Section title="LOCATION SHARING" subtitle="Latest device location and saved location timeline">{d.location?<div className="location-card"><div><MapPin size={22}/><b>{data.location.label}</b><span>{d.location.latitude.toFixed(5)}, {d.location.longitude.toFixed(5)}</span><small>{data.location.updated}</small></div><a href={mapUrl} target="_blank" rel="noreferrer">Open map <ExternalLink size={14}/></a></div>:<EmptyState icon={MapPin} title="No location update" body="A location will appear here when the paired device shares one."/>}</Section><Section title="RECENT LOCATION HISTORY">{historyLoading?<p className="muted-line">Loading location history…</p>:history.length?<div className="history-list">{history.map((p,i)=><div className="history-item" key={p.id||i}><MapPin size={17}/><div><b>{Number(p.latitude).toFixed(5)}, {Number(p.longitude).toFixed(5)}</b><span>{stamp(Number(p.capturedAt)*1000)}</span></div><a href={"https://www.google.com/maps/search/?api=1&query="+p.latitude+","+p.longitude} target="_blank" rel="noreferrer">Map</a></div>)}</div>:<EmptyState icon={Clock3} title="No location history" body="Location history will appear here after the device has shared updates."/>}</Section><Section title="BROWSING ACTIVITY"><EmptyState icon={Globe2} title="No browsing feed connected" body="This dashboard currently has no browser-history data source."/></Section><Section title="LIVE AUDIO"><EmptyState icon={Mic} title="No active audio session" body="Audio session status is not currently connected."/></Section></>}
    {tab==="Photos"&&<Section title="SHARED PHOTO GALLERY" subtitle={data.isLiveData?photoItems.length+" photos from your account":"Sample gallery preview"}>{photoItems.length?<div className="photo-grid">{photoItems.map(p=><button className="photo-card" key={p.id} onClick={()=>setSelectedPhoto({...p,preview:photoUrls[p.id]})}><div className="photo-placeholder">{photoUrls[p.id]?<img src={photoUrls[p.id]} alt={p.label}/>:<ImageIcon size={26}/>}</div><b>{p.label}</b><small>{p.date}</small></button>)}</div>:<EmptyState icon={Camera} title="Your shared gallery is ready" body="Photos synced to your family account will appear here."/>}</Section>}
    {tab==="Apps"&&<><Section title="INSTALLED APPS" subtitle={d.permissions?.apps?"App inventory shared by your device":"No app inventory has been synced"}><div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search installed apps"/></div>{apps.length?<div className="app-list">{apps.map((app,i)=><div className="simple-row" key={app.name}><span className="app-initial">{app.name.slice(0,1).toUpperCase()}</span><span>{app.name}</span><b>{app.minutes?app.minutes+" min":"Installed"}</b></div>)}</div>:<EmptyState icon={AppWindow} title="No app entries" body="App names and usage summaries appear when app sharing is enabled."/>}</Section><Section title="SOCIAL APP OVERVIEW"><EmptyState icon={Users} title="Social activity summary" body="Only installed-app inventory is available; social message contents are not part of this dashboard."/></Section></>}
    {tab==="Family"&&<><Section title="FAMILY CONTACTS" subtitle="Contact totals from paired device summaries"><div className="metric-grid"><MetricCard icon={Users} label="CONTACTS ON DEVICE" value={count(m.contactsCount)} color="cyan"/></div><EmptyState icon={Users} title="Contact directory is not synced" body="This account currently receives the contacts count only."/></Section><Section title="FAMILY ACTIVITY">{data.activity.map(a=><div className="activity-row" key={a.title}><b>{a.title}</b><span>{a.detail}</span><small>{a.time}</small></div>)}</Section></>}
    {tab==="Premium"&&<div className="premium-card"><span className="premium-pill">3-DAY FREE TRIAL</span><h2>PrinceCircle Premium</h2><b className="price">₹1,999 <small>/ month</small></b><p>One family workspace for connected device status, shared updates and daily reports.</p><ul><li>Family device dashboard and activity summaries</li><li>Shared photo gallery and location timeline</li><li>One 1-minute screen-sharing session per day</li><li>Priority family support and export reports</li></ul><div className="plan-state">Current plan: <b>{data.profile.plan||"Free"}</b> · {data.profile.trialDaysRemaining||0} trial days remaining</div></div>}
    <footer className="footer"><Brand/><span>{notice}</span></footer>
   </div>
  </main>
  {selectedPhoto&&<div className="modal-backdrop" onClick={()=>setSelectedPhoto(null)}><div className="photo-modal" onClick={e=>e.stopPropagation()}><button onClick={()=>setSelectedPhoto(null)}><X/></button>{selectedPhoto.preview||photoUrls[selectedPhoto.id]?<img src={selectedPhoto.preview||photoUrls[selectedPhoto.id]} alt={selectedPhoto.label}/>:<div className="photo-modal-placeholder"><ImageIcon size={42}/></div>}<b>{selectedPhoto.label}</b></div></div>}
 </div>
}
