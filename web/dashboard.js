"use strict";const API=location.origin,$=id=>document.getElementById(id);let token=localStorage.getItem("fg_token")||"",refresh=localStorage.getItem("fg_refresh")||"";function clear(){["fg_token","fg_refresh","fg_email"].forEach(k=>localStorage.removeItem(k));location.replace("/login.html")}function err(d,s){let x=d?.detail??d?.message;if(typeof x==="string"&&x)return x;return s===401?"Sign in again.":"Request failed ("+s+")."}async function renew(){if(!refresh)throw Error("Sign in again.");let r=await fetch(API+"/auth/refresh",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({refreshToken:refresh})}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(err(d,r.status));token=d.idToken;refresh=d.refreshToken;localStorage.setItem("fg_token",token);localStorage.setItem("fg_refresh",refresh)}async function api(path,opt={},retry=true){let h={"Content-Type":"application/json"};if(token)h.Authorization="Bearer "+token;const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);let r,d;try{r=await fetch(API+path,{...opt,headers:h,signal:controller.signal});d=await r.json().catch(()=>({}))}catch(e){if(e.name==="AbortError")throw Error("Server response timed out. Please tap this tab to retry.");throw Error("Network connection failed. Please check your connection and retry.")}finally{clearTimeout(timer)}if(r.status===401&&retry&&refresh){await renew();return api(path,opt,false)}if(!r.ok)throw Error(err(d,r.status));return d}function msg(id,t){$(id).textContent=t}function node(t,cls=""){let n=document.createElement("p");n.textContent=t;n.className=cls;return n}function tab(t){activeDashboardTab=t;document.querySelectorAll('[id^="tab-"]').forEach(x=>x.classList.toggle("hidden",x.id!=="tab-"+t));document.querySelectorAll("[data-tab]").forEach(x=>x.setAttribute("aria-selected",String(x.dataset.tab===t)))}document.addEventListener("click",e=>{const x=e.target.closest("[data-tab]");if(!x)return;e.preventDefault();const name=x.dataset.tab;tab(name);loadTab(name)},{capture:true});async function logout(){try{if(refresh)await fetch(API+"/auth/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({refreshToken:refresh})})}finally{clear()}}$("logout").onclick=logout;$("logout-top").onclick=logout;async function profile(){try{let p=await api("/api/profile");$("top-email").textContent=p.email||"—";$("profile-email").textContent=p.email||"—";$("profile-id").textContent=p.uid||"—";$("profile-created").textContent=p.createdAt?new Date(p.createdAt*1000).toLocaleDateString():"—";$("profile-name").value=p.name||"";$("profile-phone").value=p.phone||"";$("profile-message").textContent="";await billing()}catch(e){$("profile-message").textContent="Unable to load profile: "+e.message;throw e}}$("save-profile").onclick=async()=>{let b=$("save-profile");b.disabled=true;msg("profile-message","Saving…");try{await api("/api/profile",{method:"PUT",body:JSON.stringify({name:$("profile-name").value,phone:$("profile-phone").value})});msg("profile-message","Profile saved.");await profile()}catch(e){msg("profile-message",e.message)}finally{b.disabled=false}};async function billing(){let b=await api("/billing/status");const plan=b.plan==="premium"?"Premium active":b.plan==="trial"?"Free trial":"Free plan";$("premium-state").textContent=plan;$("premium-detail").textContent=b.trial?.active?Math.ceil(b.trial.secondsRemaining/86400)+" trial day(s) remaining":b.expiresAt?"Expires "+new Date(b.expiresAt*1000).toLocaleDateString():"Upgrade for ₹1,999/month";if($("profile-plan"))$("profile-plan").textContent=plan;if($("profile-expiry"))$("profile-expiry").textContent=b.trial?.active?Math.ceil(b.trial.secondsRemaining/86400)+" trial day(s) remaining":b.expiresAt?"Expires "+new Date(b.expiresAt*1000).toLocaleDateString():"No active expiry"}async function devices(){
let root=$("device-list");root.replaceChildren();let own=await api("/devices");const ownDevices=own.devices||[];
if(!ownDevices.length)root.append(node("No registered devices yet. Sign in from the official APK on each device you own."));
function addLocation(card,v){
 const loc=v.location;if(!loc){card.append(node("Live GPS location unavailable. The device owner must start location sharing.","muted text-sm mt-2"));return}
 const lat=Number(loc.latitude),lon=Number(loc.longitude);
 card.append(node("GPS: "+lat.toFixed(6)+", "+lon.toFixed(6),"muted text-sm mt-2"));
 const updated=loc.updatedAt||v.locationUpdatedAt||loc.capturedAt;
 if(updated)card.append(node("Location updated: "+new Date(Number(updated)*1000).toLocaleString(),"muted text-xs mt-1"));
 const map=document.createElement("a");map.className="btn secondary mt-3 inline-block";map.textContent="Open in Google Maps";
 map.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(lat+","+lon);map.target="_blank";map.rel="noopener noreferrer";card.append(map);
}
ownDevices.forEach(v=>{
 let card=document.createElement("div");card.className="border border-slate-700 rounded-xl p-4 mb-3";
 card.append(node(v.deviceName+" · "+v.platform,"font-bold"),node("Device ID: "+v.deviceId,"muted text-xs break-all"),
 node((v.online?"● ONLINE":"● OFFLINE")+" · Last heartbeat "+(v.lastSeen?new Date(v.lastSeen*1000).toLocaleString():"Unknown")+" · Battery "+(v.batteryPercent==null?"N/A":v.batteryPercent+"%"),"text-sm mt-2 "+(v.online?"text-emerald-300":"text-rose-300")));
 card.append(node("Storage · Not reported by this device yet","muted text-xs mt-2"));
 const permissionGrid=document.createElement("div");permissionGrid.className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-3";
 const state=(value)=>value?"ON":"OFF";
 permissionGrid.append(
  node("Location permission · "+state(v.location_granted),"rounded-lg border border-slate-700 px-3 py-2 text-xs"),
  node("Usage Access · "+state(v.usage_granted),"rounded-lg border border-slate-700 px-3 py-2 text-xs"),
  node("Call Log permission · "+state(v.calls_granted),"rounded-lg border border-slate-700 px-3 py-2 text-xs"),
  node("Contacts permission · "+state(v.contacts_granted),"rounded-lg border border-slate-700 px-3 py-2 text-xs"),
  node("Apps sync consent · "+state(v.apps_sync_enabled),"rounded-lg border border-slate-700 px-3 py-2 text-xs"),
  node("Calls/contacts consent · "+state(v.calls_contacts_sync_enabled),"rounded-lg border border-slate-700 px-3 py-2 text-xs")
 );
 card.append(permissionGrid);
 card.append(node("Last Synced · "+(v.summary_last_synced_at?new Date(Number(v.summary_last_synced_at)*1000).toLocaleString():"Not synced yet"),"muted text-xs mt-2"));
 addLocation(card,v);
 api("/api/devices/"+encodeURIComponent(v.deviceId)+"/locations?limit=20").then(data=>{const history=document.createElement("section");history.className="rounded-xl border border-slate-700 p-4 mt-3";history.append(node("Location History Timeline","font-semibold text-teal-200"));(data.locations||[]).forEach(point=>history.append(node(new Date(Number(point.capturedAt)*1000).toLocaleString()+" · "+Number(point.latitude).toFixed(5)+", "+Number(point.longitude).toFixed(5),"muted text-xs mt-2")));if(!data.locations?.length)history.append(node("No location history available.","muted text-sm mt-2"));card.append(history)}).catch(()=>{card.append(node("Location history unavailable. Check that location consent is enabled.","muted text-xs mt-2"))});
 const summaryGrid=document.createElement("div");summaryGrid.className="grid md:grid-cols-2 gap-3 mt-4";
 const appsCard=document.createElement("section");appsCard.className="rounded-xl border border-slate-700 bg-slate-900/60 p-4";
 appsCard.append(node("Installed Apps & Today's Screen Time","font-semibold text-teal-200"));
 const appList=Array.isArray(v.installed_apps)?v.installed_apps:[];
 if(v.apps_sync_enabled){
  appsCard.append(node("Screen time: "+Number(v.screen_time_minutes||0)+" minutes","muted text-sm mt-2"));
  const labels=appList.map(x=>typeof x==="string"?x:(x?.name||"Unknown app"));
  appsCard.append(node(labels.length?labels.join(" · "):"No app summary shared yet.","muted text-sm mt-2 break-words"));
 }else appsCard.append(node("App and usage sync is OFF. No stored app details are displayed.","muted text-sm mt-2"));
 const callsCard=document.createElement("section");callsCard.className="rounded-xl border border-slate-700 bg-slate-900/60 p-4";
 const callSeconds=Number(v.today_calls_duration_sec||0),callDuration=Math.floor(callSeconds/3600)+"h "+Math.floor((callSeconds%3600)/60)+"m";
 callsCard.append(node("Today's Calls & Contacts Summary","font-semibold text-teal-200"));
 if(v.calls_contacts_sync_enabled)callsCard.append(node("Total calls: "+Number(v.today_calls_count||0),"muted text-sm mt-2"),node("Total call duration: "+callDuration,"muted text-sm mt-1"),node("Total contacts: "+Number(v.contacts_count||0),"muted text-sm mt-1"));
 else callsCard.append(node("Calls and contacts sync is OFF. No stored summary is displayed.","muted text-sm mt-2"));
 summaryGrid.append(appsCard,callsCard);card.append(summaryGrid);
 const commandPanel=document.createElement("section");commandPanel.className="rounded-xl border border-slate-700 p-4 mt-4";
 commandPanel.append(node("Remote safety controls","font-semibold text-teal-200"),node("Commands are delivered while Golden Prince is open on the device. Alerts need notification permission. An in-app pause always requires the device user's acceptance and can be unlocked locally.","muted text-xs mt-2"));
 const commandButtons=document.createElement("div");commandButtons.className="flex flex-wrap gap-2 mt-3";
 const sendCommand=async(kind,label)=>{const message=kind==="ring"?"A family member is requesting your attention.":kind==="in_app_lock_request"?"A family member requested a temporary Golden Prince pause.":"A family safety alert was sent.";if(kind==="in_app_lock_request"&&!confirm("Send an in-app pause request? The device user must accept it, and can decline."))return;if(kind!=="in_app_lock_request"&&!confirm("Send "+label+" to "+v.deviceName+"?"))return;const button=commandButtons.querySelector('[data-command="'+kind+'"]');if(button)button.disabled=true;try{const result=await api("/api/devices/"+encodeURIComponent(v.deviceId)+"/commands",{method:"POST",body:JSON.stringify({kind,message,requiresLocalAcceptance:kind==="in_app_lock_request",ttlSeconds:120})});msg("notice",label+" queued for "+v.deviceName+" ("+result.status+").");}catch(e){msg("notice","Could not send "+label+": "+e.message)}finally{if(button)button.disabled=false}};
 for(const [kind,label] of [["alert","Send alert"],["ring","Ring device"],["in_app_lock_request","Request in-app pause"]]){const button=document.createElement("button");button.type="button";button.className="btn secondary";button.textContent=label;button.dataset.command=kind;button.onclick=()=>sendCommand(kind,label);commandButtons.append(button)}
 commandPanel.append(commandButtons);card.append(commandPanel);
 let remove=document.createElement("button");remove.className="btn secondary mt-3";remove.textContent="Remove this device";
 remove.onclick=async()=>{if(!confirm("Remove "+v.deviceName+" from this account?"))return;try{await api("/devices/"+encodeURIComponent(v.deviceId),{method:"DELETE"});await devices()}catch(e){msg("notice",e.message)}};
 card.append(remove);root.append(card)
});
}

let activeDashboardTab="overview";
function setSyncStatus(message){const target=$("fg-sync-status");if(target)target.textContent=message}
async function syncDashboard(){
 const button=$("fg-sync-now");if(button)button.disabled=true;
 setSyncStatus("Refreshing account and device data…");
 try{
  await Promise.all([api("/api/profile"),api("/billing/status"),api("/devices")]);
  const selected=document.querySelector('[data-tab="'+activeDashboardTab+'"]');
  if(selected)selected.click();
  setSyncStatus("Account and device data refreshed at "+new Date().toLocaleTimeString());
 }catch(error){setSyncStatus("Refresh failed: "+error.message)}
 finally{if(button)button.disabled=false}
}
async function exportDashboardData(){
 const button=$("fg-export-data");if(button)button.disabled=true;
 setSyncStatus("Preparing your account data export…");
 try{
  const [profile,billing,deviceResponse,paymentResponse,mediaResponse]=await Promise.all([
   api("/api/profile"),api("/billing/status"),api("/devices"),api("/payment/my-utr"),api("/api/media").catch(()=>({items:[]}))
  ]);
  const devices=await Promise.all((deviceResponse.devices||[]).map(async device=>{
   let locationHistory=[];
   try{const history=await api("/api/devices/"+encodeURIComponent(device.deviceId)+"/locations?limit=100");locationHistory=history.locations||[]}catch(_){}
   return {...device,locationHistory};
  }));
  const payload={product:"PrinceCircle",exportedAt:new Date().toISOString(),notice:"This export contains only data available to your signed-in account. Sharing remains subject to each device's consent.",profile,billing,devices,payments:paymentResponse.payments||[],sharedMedia:(mediaResponse.items||[]).map(item=>({id:item.id,filename:item.filename,sizeBytes:item.sizeBytes,createdAt:item.createdAt}))};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);const link=document.createElement("a");
  link.href=url;link.download="princecircle-account-export-"+new Date().toISOString().slice(0,10)+".json";
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  setSyncStatus("Export prepared and downloaded. Keep this file private.");
 }catch(error){setSyncStatus("Export failed: "+error.message)}
 finally{if(button)button.disabled=false}
}
$("fg-sync-now")?.addEventListener("click",syncDashboard);
$("fg-export-data")?.addEventListener("click",exportDashboardData);
async function payments(){let d=await api("/payment/my-utr"),root=$("payment-history");root.replaceChildren();if(!d.payments?.length){root.append(node("No payment history.","muted"));return}d.payments.forEach(p=>root.append(node("₹"+(p.amount_paise/100).toFixed(2)+" · "+p.status.toUpperCase()+" · UTR "+p.utr+(p.review_note?" · Review: "+p.review_note:"")+" · "+new Date(p.created*1000).toLocaleString(),"border border-slate-700 rounded-xl p-4 mb-3")))}async function privacy(){const d=await api("/devices"),root=$("consent-controls");root.replaceChildren();const own=d.devices||[];if(!own.length){root.append(node("No device registered to this account yet. Sign in on your own Android device first."));return}for(const device of own){const consent=await api("/api/privacy/consent?device_id="+encodeURIComponent(device.deviceId));const card=document.createElement("div");card.className="border border-slate-700 rounded-xl p-4 mb-3";card.append(node(device.deviceName+" · "+device.platform,"font-semibold"),node("Controls apply only to this device registered to your account.","muted text-xs mt-1"));for(const [key,label] of [["location","Location sharing"],["battery","Battery percentage"],["summaries","Device summaries"],["sms_summary","SMS safety summary"]]){const row=document.createElement("label");row.className="flex items-center justify-between gap-3 py-3 border-t border-slate-700 mt-2";const title=node(label,"text-sm");const toggle=document.createElement("input");toggle.type="checkbox";toggle.checked=!!consent[key];toggle.setAttribute("aria-label",label+" consent");toggle.onchange=async()=>{toggle.disabled=true;const wanted=toggle.checked;try{await api("/api/privacy/consent",{method:"POST",body:JSON.stringify({deviceId:device.deviceId,[key]:wanted})});msg("notice",label+" "+(wanted?"enabled":"disabled")+" for "+device.deviceName)}catch(e){toggle.checked=!wanted;msg("notice",e.message)}finally{toggle.disabled=false}};row.append(title,toggle);card.append(row)}root.append(card)}}async function upi(){let c=await api("/payment/upi-config");$("upi-qr").replaceChildren();if(!c.enabled){msg("upi-info",c.message);return}const amount=(Number(c.amount)||0)/100;msg("upi-info","Pay ₹"+amount.toLocaleString("en-IN")+" to "+c.payeeName+" · "+c.upiId+" · 30 days after manual approval.");$("upi-link").href=c.upiUri;$("upi-link").classList.remove("hidden");if(window.QRCode)new QRCode($("upi-qr"),{text:c.upiUri,width:170,height:170})}$("refresh-devices").onclick=()=>devices().catch(e=>msg("notice",e.message));$("refresh-payments").onclick=()=>payments().catch(e=>msg("notice",e.message));$("upgrade").onclick=()=>{tab("payments");upi().catch(e=>msg("upi-info",e.message))};$("submit-utr").onclick=async()=>{let utr=$("utr").value.trim();try{if(!/^\d{12}$/.test(utr))throw Error("Enter exactly 12 digits.");let d=await api("/payment/submit-utr",{method:"POST",body:JSON.stringify({utr})});msg("utr-message",d.message);$("utr").value="";await payments()}catch(e){msg("utr-message",e.message)}};$("delete-account").onclick=async()=>{if(!confirm("Permanently delete this account and its service records?"))return;try{await api("/account-data",{method:"DELETE"});clear()}catch(e){msg("delete-message",e.message)}};let fgLivePeer=null,fgLivePoll=null,fgLiveSeen=new Set(),fgLiveSession=null,fgLiveClientId="dashboard-"+(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random());
async function fgSendSignal(sessionId,kind,payload){return api("/api/webrtc/"+encodeURIComponent(sessionId)+"/signals",{method:"POST",body:JSON.stringify({kind,senderId:fgLiveClientId,payload})})}
async function fgConnectLive(session){
 if(fgLivePeer)fgDisconnectLive(false);
 fgLiveSession=session.sessionId;fgLiveSeen=new Set();const video=$("fg-live-video");video.srcObject=null;
 const pc=new RTCPeerConnection({iceServers:session.iceServers||[]});fgLivePeer=pc;
 pc.ontrack=e=>{video.srcObject=e.streams[0]||new MediaStream([e.track]);video.play().catch(()=>{})};
 pc.onicecandidate=e=>{if(e.candidate)fgSendSignal(session.sessionId,"ice",e.candidate.toJSON()).catch(x=>msg("notice","ICE signaling failed: "+x.message))};
 pc.onconnectionstatechange=()=>msg("notice","Live viewer: "+pc.connectionState);
 let pendingIce=[];
 const poll=async()=>{if(fgLivePeer!==pc)return;try{const data=await api("/api/webrtc/"+encodeURIComponent(session.sessionId)+"/signals?sender_id="+encodeURIComponent(fgLiveClientId));for(const signal of data.signals||[]){if(!signal.signalId||fgLiveSeen.has(signal.signalId))continue;fgLiveSeen.add(signal.signalId);if(signal.kind==="offer"){await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await fgSendSignal(session.sessionId,"answer",{type:answer.type,sdp:answer.sdp});for(const c of pendingIce)await pc.addIceCandidate(c);pendingIce=[]}else if(signal.kind==="ice"){const c=new RTCIceCandidate(signal.payload);if(pc.remoteDescription)await pc.addIceCandidate(c);else pendingIce.push(c)}else if(signal.kind==="end"){fgDisconnectLive(false);msg("notice","The phone ended live sharing.")}}}catch(e){msg("notice","Live viewer signaling: "+e.message)}};
 await poll();fgLivePoll=setInterval(poll,1000);msg("notice","Connecting to the user-started phone sharing session…")
}
function fgDisconnectLive(notify=true){if(fgLivePoll)clearInterval(fgLivePoll);fgLivePoll=null;if(notify&&fgLiveSession)fgSendSignal(fgLiveSession,"end",{}).catch(()=>{});if(fgLivePeer){fgLivePeer.ontrack=null;fgLivePeer.close()}fgLivePeer=null;fgLiveSession=null;$("fg-live-video").srcObject=null}
async function fgLoadLiveSessions(){const root=$("fg-live-sessions");root.replaceChildren();try{const d=await api("/api/webrtc/sessions");const sessions=d.sessions||[];if(!sessions.length){root.append(node("No active sessions. Start screen or camera sharing from the signed-in Golden Prince Android app first.","muted"));return}sessions.forEach(session=>{const card=document.createElement("div");card.className="border border-slate-700 rounded-xl p-4 mb-3";card.append(node("Device "+session.deviceId+" · Expires "+new Date(Number(session.expiresAt)*1000).toLocaleTimeString(),"text-sm"));const connect=document.createElement("button");connect.type="button";connect.className="btn primary mt-3";connect.textContent="Connect to live session";connect.onclick=()=>fgConnectLive(session).catch(e=>msg("notice","Could not connect: "+e.message));card.append(connect);root.append(card)})}catch(e){root.append(node("Could not load live sessions: "+e.message,"text-rose-300"))}}
$("fg-refresh-live").onclick=()=>fgLoadLiveSessions();$("fg-stop-live-view").onclick=()=>fgDisconnectLive(true);
async function loadTab(name){try{if(name==="payments"){await Promise.all([payments(),upi()])}else if(name==="premium"){await billing()}else if(name==="profile"){await profile()}else if(name==="devices"){await devices()}else if(name==="privacy"){await privacy()}else if(name==="live-sharing"){await fgLoadLiveSessions()}msg("notice",name[0].toUpperCase()+name.slice(1)+" section updated.")}catch(e){msg("notice",name[0].toUpperCase()+name.slice(1)+" section could not load: "+e.message)}}(async()=>{if(!token){location.replace("/login.html");return}try{await api("/account/profile");msg("notice","Account verified. Loading dashboard sections…");const first=await Promise.allSettled([profile()]);const failed=first.filter(x=>x.status==="rejected").length;msg("notice",failed?"Dashboard opened; profile needs a refresh.":"Dashboard ready. Open a section to load its latest data.")}catch(e){if(/401|invalid|revoked|expired|sign in/i.test(e.message))clear();else msg("notice","Dashboard connection issue: "+e.message+" — use Refresh on the affected section.")}})();