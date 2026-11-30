import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "./api.js";
import { UsageSummaryCard, LocationCard, AppUsageCard, SharedPhotosCard, DeviceStatusFooter } from "./components/Cards.jsx";

export default function Dashboard() {
  const [profile, setProfile] = useState(null);
  const [devices, setDevices] = useState([]);
  const [media, setMedia] = useState({ items: [] });
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [p, d, m] = await Promise.all([
        api("/api/profile"), api("/devices"),
        api("/api/media").catch(() => ({ items: [] }))
      ]);
      const rows = d.devices || [];
      setProfile(p); setDevices(rows); setMedia(m);
      setSelectedId(current => rows.some(x => x.deviceId === current) ? current : (rows[0]?.deviceId || ""));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); setSyncing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  const device = useMemo(() => devices.find(x => x.deviceId === selectedId) || null, [devices, selectedId]);

  if (loading) return <main className="min-h-screen p-8 text-slate-100">Loading PrinceCircle…</main>;

  return <main className="mx-auto min-h-screen max-w-7xl space-y-5 p-4 md:p-8">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-5">
      <div><p className="text-xs font-bold tracking-widest text-teal-300">PRIVACY-FIRST FAMILY DASHBOARD</p>
        <h1 className="mt-1 text-2xl font-black">Prince</h1>
        <p className="mt-0.5 text-xs font-semibold tracking-wider text-slate-400">7842374273</p>
        <p className="mt-1 text-sm text-slate-400">{device?.deviceName || "No device connected"} · {device?.online ? "Online" : "Offline"}</p>
        <p className="mt-1 text-xs text-slate-500">Signed in: {profile?.email || "Account"}</p>
      </div>
      <button onClick={async () => { setSyncing(true); await load(); }} disabled={syncing}
        className="flex items-center gap-2 rounded-xl bg-teal-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-50">
        <RefreshCw className="h-4 w-4" />{syncing ? "Syncing…" : "Sync Now"}
      </button>
    </header>

    {devices.length > 1 && <label className="block text-sm text-slate-300">Select device
      <select className="ml-3 rounded-lg border border-slate-700 bg-slate-900 p-2" value={selectedId}
        onChange={e => setSelectedId(e.target.value)}>
        {devices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.deviceName}</option>)}
      </select>
    </label>}
    {error && <p role="alert" className="rounded-xl bg-rose-950 p-3 text-rose-200">{error}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      <UsageSummaryCard device={device} />
      <LocationCard device={device} />
      <AppUsageCard device={device} />
      <SharedPhotosCard media={media} />
    </div>
    <DeviceStatusFooter device={device} />
    <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4" />
      Only explicitly consented summaries and user-started sharing are shown. No recordings, private messages or browsing history are collected.
    </p>
  </main>;
}
