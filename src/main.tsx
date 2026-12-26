import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { api, json } from "./lib/api.js";
import { Connections } from "./views/Connections.js";
import { Events } from "./views/Events.js";
import { IncidentDetails } from "./views/IncidentDetails.js";
import { Inspector } from "./views/Inspector.js";
import { Overview } from "./views/Overview.js";
import { Playground } from "./views/Playground.js";
import { Overview as OverviewData, Action } from "./types.js";
import { LoadingScreen } from "./components/LoadingScreen.js";

function App() {
  const [overview, setOverview] = useState<OverviewData | null>(null); const [tab, setTab] = useState("Overview"); const [eventStatus, setEventStatus] = useState("all"); const [sending, setSending] = useState(false); const [notice, setNotice] = useState(""); const [preset, setPreset] = useState("stripe"); const [count, setCount] = useState(10); const [eventId, setEventId] = useState<string | null>(null); const [incidentId, setIncidentId] = useState<string | null>(null);
  const refresh = () => api("/api/overview").then(setOverview).catch(error => setNotice(error.message));
  useEffect(() => { refresh(); const timer = setInterval(refresh, 2500); return () => clearInterval(timer); }, []);
  const send = async (sourceId?: string, payload?: unknown) => { setSending(true); setNotice(""); try { const result = await api("/api/playground/send", json({ count, preset, sourceId, payload })); setNotice(`${result.accepted} event${result.accepted === 1 ? "" : "s"} accepted · ${result.deliveriesCreated} deliveries created`); refresh(); } catch (error) { setNotice((error as Error).message); } finally { setSending(false); } };
  const setMode = async (id: string, mode: string) => { await api(`/api/demo/receivers/${id}/mode`, json({ mode })); refresh(); };
  const replay: Action = async deliveryIds => { const result = await api("/api/replay", json({ deliveryIds })); setNotice(`${result.queued} delivery${result.queued === 1 ? "" : "ies"} queued for replay`); refresh(); };
  if (!overview) return <LoadingScreen />;
  const failing = overview.destinations.find(destination => Number(destination.attention) > 0 || Number(destination.last_status) >= 500);
  const nav = ["Overview", "Events", "Connections", "Playground"];
  return <div className="shell"><header className="topbar"><div className="brand"><span className="brand-mark">H</span><span>Holdfast</span></div><nav>{nav.map(item => <button className={tab === item ? "nav active" : "nav"} onClick={() => setTab(item)} key={item}>{item}</button>)}</nav></header><main>
    {tab === "Overview" && <Overview overview={overview} failing={failing} setMode={setMode} onIncident={(id: string) => id && setIncidentId(id)} onEvents={(filter: string) => { setEventStatus(filter); setTab("Events"); }} onConnections={() => setTab("Connections")} onEvent={setEventId} />}
    {tab === "Events" && <Events initialStatus={eventStatus} onSelect={setEventId} onReplay={replay} />}
    {tab === "Connections" && <Connections destinations={overview.destinations} />}
    {tab === "Playground" && <Playground preset={preset} setPreset={setPreset} count={count} setCount={setCount} sending={sending} send={send} retrySchedule={overview.retrySchedule} notice={notice} />}
    {eventId && <Inspector id={eventId} onClose={() => setEventId(null)} onReplay={replay} />}
    {incidentId && <IncidentDetails id={incidentId} onClose={() => setIncidentId(null)} onReplay={replay} />}
  </main><footer>Holdfast · durable acceptance · at-least-once delivery</footer></div>;
}

createRoot(document.getElementById("root")!).render(<App />);
