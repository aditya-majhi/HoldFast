import { useEffect, useState } from "react";
import { api, json } from "../lib/api.js";
import { StatusPill } from "../components/StatusPill.js";
import { PageLoading } from "../components/PageLoading.js";
import "../styles/connections.css";

export function Connections({ destinations }: any) {
  const [connectionData, setConnectionData] = useState<any>(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [kind, setKind] = useState("built-in");
  const [sourceId, setSourceId] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [sourceName, setSourceName] = useState("");
  const [sourceDestinations, setSourceDestinations] = useState<string[]>([]);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceNotice, setSourceNotice] = useState("");

  const load = () => api("/api/connections").then(data => { setConnectionData(data); setSourceId(current => current || data.sources[0]?.id || ""); }).catch(error => setLoadError((error as Error).message));
  useEffect(() => { load(); }, []);

  const createDestination = async () => {
    setSaving(true); setNotice("");
    try {
      const result = await api("/api/destinations", json({ name, endpoint, kind, sourceId }));
      setNotice(`${result.name} was saved and connected to ${connectionData.sources.find((source: any) => source.id === result.sourceId)?.name || "the selected source"}.`);
      setName(""); setEndpoint(""); await load();
    } catch (error) { setNotice((error as Error).message); }
    finally { setSaving(false); }
  };

  const resetModes = async () => { try { await api("/api/demo/receivers/reset", json({})); setNotice("Built-in receiver modes reset to healthy."); await load(); } catch (error) { setNotice((error as Error).message); } };
  const createSource = async () => { try { const result = await api("/api/sources", json({ name: sourceName, destinationIds: sourceDestinations })); setSourceUrl(result.incomingUrl); setSourceNotice("Source created. Copy this URL into your webhook provider; it is shown only once."); setSourceName(""); setSourceDestinations([]); await load(); } catch (error) { setSourceNotice((error as Error).message); } };
  const disconnect = async (destinationId: string) => { try { await api("/api/routes", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ sourceId, destinationId }) }); setNotice("Route disconnected. Future events will no longer use it."); await load(); } catch (error) { setNotice((error as Error).message); } };
  const connect = async (destinationId: string) => { try { await api("/api/routes", json({ sourceId, destinationIds: [destinationId] })); setNotice("Destination connected to the selected source."); await load(); } catch (error) { setNotice((error as Error).message); } };
  const routeDestinationIds = new Set((connectionData?.routes ?? []).filter((route: any) => route.source_id === sourceId).map((route: any) => route.destination_id));

  if (!connectionData) return <section className="section full"><p className="eyebrow">CONNECTIONS</p><h1>Sources and destinations</h1><PageLoading label="Loading sources and routes" /></section>;
  return <section className="section full connections-page">
    <p className="eyebrow">CONNECTIONS</p><h1>Sources and destinations</h1>
    <p className="lede">A connected destination receives future events from its selected source. Existing events remain unchanged.</p>
    {loadError && <p className="notice">Could not load connection details: {loadError}</p>}
    <div className="source-grid">{connectionData.sources.map((source: any) => {
      const connected = connectionData.routes.filter((route: any) => route.source_id === source.id).map((route: any) => connectionData.destinations.find((destination: any) => destination.id === route.destination_id)?.name).filter(Boolean);
      return <div className="source-card" key={source.id}><div className="source-card-title"><strong>{source.name}</strong><span>{connected.length}</span></div><small>connected destination{connected.length === 1 ? "" : "s"}</small><p>{connected.length ? connected.join(", ") : "No destinations connected"}</p></div>;
    })}</div>
    <div className="connection-form connection-panel"><p className="eyebrow">INCOMING WEBHOOKS</p><h2>Create a source URL</h2><p className="muted">Create a URL for services that send events to Holdfast.</p>
      <label>Source name<input value={sourceName} onChange={event => setSourceName(event.target.value)} placeholder="Shopify" /></label>
      <span>Connect destinations (optional)</span>{connectionData.destinations.map((destination: any) => <label className="checkbox-label" key={destination.id}><input type="checkbox" checked={sourceDestinations.includes(destination.id)} onChange={event => setSourceDestinations(current => event.target.checked ? [...current, destination.id] : current.filter(id => id !== destination.id))} />{destination.name}</label>)}
      <button className="primary-button" disabled={!sourceName.trim()} onClick={createSource}>Add source</button>{sourceNotice && <p className="notice">{sourceNotice}</p>}{sourceUrl && <div className="generated-url"><code>{sourceUrl}</code><button className="outline-button" onClick={() => navigator.clipboard?.writeText(sourceUrl)}>Copy webhook URL</button></div>}
    </div>
    <div className="connection-form connection-panel"><p className="eyebrow">OUTGOING DESTINATIONS</p><h2>Choose where events go</h2><p className="muted">Connect a receiving application to a source. Existing delivery history is never changed.</p>
      <label>Name<input value={name} onChange={event => setName(event.target.value)} placeholder="Billing API" /></label>
      <label>Source<select value={sourceId} onChange={event => setSourceId(event.target.value)}>{connectionData.sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}</select></label>
      <label>Type<select value={kind} onChange={event => setKind(event.target.value)}><option value="built-in">Built-in receiver</option><option value="external">External HTTPS endpoint</option></select></label>
      <label>{kind === "built-in" ? "Endpoint URL (optional)" : "HTTPS endpoint URL"}<input value={endpoint} onChange={event => setEndpoint(event.target.value)} placeholder={kind === "built-in" ? "Leave blank to generate a controlled receiver" : "https://api.example.com/webhooks"} /></label>
      {kind === "external" && <small>Use a public HTTPS endpoint. Local, private-network, credential-bearing, and non-HTTPS URLs are rejected.</small>}
      <button className="primary-button" disabled={saving || !name || !sourceId} onClick={createDestination}>{saving ? "Saving..." : "Save and connect"}</button>
      <button className="outline-button" onClick={resetModes}>Reset receiver modes</button>{notice && <p className="notice">{notice}</p>}
    </div>
    <div className="connection-list">{connectionData.destinations.map((destination: any) => <div className="connection-row" key={destination.id}><div><strong>{destination.name}</strong><small>{destination.kind === "built-in" ? destination.endpoint.split("/receiver/")[1] || destination.endpoint : destination.endpoint}</small></div><span>{routeDestinationIds.has(destination.id) ? "Connected to selected source" : "Configured, not connected to selected source"}</span>{routeDestinationIds.has(destination.id) ? <button className="text-button" onClick={() => disconnect(destination.id)}>Disconnect</button> : <button className="text-button" onClick={() => connect(destination.id)}>Connect</button>}<StatusPill status={destination.mode} /></div>)}</div>
  </section>;
}
