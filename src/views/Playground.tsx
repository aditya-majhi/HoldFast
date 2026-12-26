import React, { useEffect, useState } from "react";
import { api, json } from "../lib/api.js";
import { PageLoading } from "../components/PageLoading.js";

export function Playground({ preset, setPreset, count, setCount, sending, send, retrySchedule, notice }: any) {
  const [connections, setConnections] = useState<any>(null);
  const [sourceId, setSourceId] = useState("");
  const [customJson, setCustomJson] = useState('{"type":"order.updated","data":{"order":"demo-order"}}');
  const [jsonError, setJsonError] = useState("");
  useEffect(() => { api("/api/connections").then(data => { setConnections(data); setSourceId(data.sources.find((source: any) => source.name === "Store events")?.id || data.sources[0]?.id || ""); }); }, []);
  const selectedSource = connections?.sources.find((source: any) => source.id === sourceId);
  const connected = connections?.routes.filter((route: any) => route.source_id === sourceId).map((route: any) => connections.destinations.find((destination: any) => destination.id === route.destination_id)).filter(Boolean) ?? [];
  const setMode = async (destinationId: string, mode: string) => { await api(`/api/demo/receivers/${destinationId}/mode`, json({ mode })); const data = await api("/api/connections"); setConnections(data); };
  const resetModes = async () => { await api("/api/demo/receivers/reset", json({})); const data = await api("/api/connections"); setConnections(data); };
  const submit = () => { let payload: unknown; if (preset === "custom") { try { payload = JSON.parse(customJson); setJsonError(""); } catch { setJsonError("Enter valid JSON before sending."); return; } } send(sourceId, payload); };
  if (!connections) return <section className="playground"><p className="eyebrow">CONTROLLED PLAYGROUND</p><h1>Send a real event through Holdfast</h1><PageLoading label="Loading configured sources" /></section>;
  return <section className="playground"><p className="eyebrow">CONTROLLED PLAYGROUND</p><h1>Send a real event through Holdfast</h1><p className="lede">Synthetic events use the selected source’s real routes and the same durable delivery pipeline as incoming webhooks.</p><div className="play-grid"><div className="form-panel">
    <label>Source<select value={sourceId} onChange={event => setSourceId(event.target.value)}>{connections.sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}</select></label>
    <p className="muted">Destinations receiving this event: {connected.length ? connected.map((destination: any) => destination.name).join(", ") : "none — connect a destination first"}</p>
    <div className="receiver-controls"><strong>Built-in receiver controls</strong>{connected.map((destination: any) => destination.kind === "built-in" && <label key={destination.id}>{destination.name}<select value={destination.mode} onChange={event => setMode(destination.id, event.target.value)}><option value="healthy">Healthy</option><option value="unavailable">503 Unavailable</option><option value="slow">Slow receiver</option></select></label>)}<button className="outline-button" onClick={resetModes}>Reset receiver modes</button></div>
    <label>Payload preset<select value={preset} onChange={e => setPreset(e.target.value)}><option value="stripe">Stripe · payment_intent.succeeded</option><option value="shopify">Shopify · orders/create</option><option value="github">GitHub · push</option><option value="custom">Custom JSON</option></select></label>
    {preset === "custom" && <label>JSON payload<textarea value={customJson} onChange={event => setCustomJson(event.target.value)} rows={8} spellCheck={false} />{jsonError && <small className="error-text">{jsonError}</small>}</label>}
    <label>Events to send<select value={count} onChange={e => setCount(Number(e.target.value))}><option value="1">1 event</option><option value="10">10 events</option><option value="100">100 events</option></select></label>
    <button className="primary-button" disabled={sending || !connected.length} onClick={submit}>{sending ? "Sending..." : "Send events"}</button>{notice && <p className="notice">{notice}</p>}
  </div><div className="schedule"><p className="eyebrow">ACTIVE RETRY SCHEDULE</p><div className="schedule-line">{retrySchedule.map((s: number, i: number) => <React.Fragment key={s}><strong>{s}s</strong>{i < retrySchedule.length - 1 && <span>→</span>}</React.Fragment>)}</div><p>All Playground events are persisted before delivery and fan out independently to the connected destinations above.</p></div></div></section>;
}
