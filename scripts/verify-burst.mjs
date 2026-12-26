const baseUrl = (process.argv[2] || "http://localhost:3001").replace(/\/$/, "");
const timeoutMs = 10000;
const request = async (path, options = {}) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}${path}`, { ...options, signal: controller.signal });
    const bodyText = await response.text();
    let body = null;
    try { body = bodyText ? JSON.parse(bodyText) : null; } catch { return { statusCode: response.status, eventId: null, body: null, error: "invalid_json" }; }
    return { statusCode: response.status, eventId: body?.eventId ?? null, body, error: null };
  } catch (error) {
    return { statusCode: null, eventId: null, body: null, error: error?.name === "AbortError" ? "timeout" : "network_error" };
  } finally { clearTimeout(timeout); }
};
const connections = await request("/api/connections");
if (connections.statusCode !== 200) {
  const detail = connections.statusCode === null
    ? `The server is unreachable (${connections.error}). Start Holdfast with npm run dev:server and try again.`
    : `HTTP ${connections.statusCode}${connections.error ? ` (${connections.error})` : ""}`;
  throw new Error(`Could not load connections: ${detail}`);
}
const receivers = connections.body.destinations.filter(destination => destination.kind === "built-in").slice(0, 2);
if (receivers.length !== 2) throw new Error("Expected two built-in receivers");
const source = await request("/api/sources", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: `Burst verification ${Date.now()}`, destinationIds: receivers.map(destination => destination.id) }) });
if (source.statusCode !== 201 || !source.body?.incomingUrl) throw new Error(`Could not create verification source: HTTP ${source.statusCode}`);
const path = new URL(source.body.incomingUrl).pathname;
const started = performance.now();
const pending = [];
for (let index = 0; index < 100; index += 1) {
  const requestStarted = performance.now();
  pending.push(request(path, { method: "POST", headers: { "content-type": "application/json", "x-holdfast-preset": "burst-verification" }, body: JSON.stringify({ id: `burst-${Date.now()}-${index}`, type: "verification.event", index, created: new Date().toISOString() }) }).then(outcome => ({ index, ...outcome, latencyMs: performance.now() - requestStarted })).catch(error => ({ index, statusCode: null, eventId: null, body: null, latencyMs: performance.now() - requestStarted, error: error?.message || "unexpected_rejection" })));
}
const dispatchDurationMs = performance.now() - started;
const results = await Promise.all(pending);
const acknowledgementDurationMs = performance.now() - started;
const acceptedOutcomes = results.filter(result => result.statusCode === 202 && typeof result.eventId === "string");
const malformedResponses = results.filter(result => result.statusCode === 202 && typeof result.eventId !== "string").length + results.filter(result => result.error === "invalid_json").length;
const rejected = results.filter(result => result.statusCode !== null && result.statusCode !== 202).length;
const networkFailures = results.filter(result => result.error === "network_error" || result.error === "timeout" || result.statusCode === null).length;
const statusCounts = results.reduce((counts, result) => { const key = result.statusCode === null ? "network" : String(result.statusCode); counts[key] = (counts[key] || 0) + 1; return counts; }, {});
const diagnostics = results.filter(result => result.error || result.statusCode !== 202 || !result.eventId).slice(0, 5).map(result => ({ index: result.index, statusCode: result.statusCode, error: result.error }));
const accepted = acceptedOutcomes.map(result => result.eventId);
const latencies = results.map(result => result.latencyMs).sort((a, b) => a - b);
const percentile = value => latencies.length ? latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * value) - 1)] : 0;
const persistedIds = [];
let deliveryRecords = 0;
let missingDeliveryRecords = 0;
const verificationStarted = performance.now();
for (let offset = 0; offset < accepted.length; offset += 8) {
  const batch = await Promise.all(accepted.slice(offset, offset + 8).map(eventId => request(`/api/events/${eventId}`)));
  for (const event of batch) {
    const deliveries = event.body?.deliveries ?? [];
    const destinationIds = deliveries.map(delivery => delivery.destination_id).sort();
    const expected = receivers.map(receiver => receiver.id).sort();
    if (event.statusCode === 200 && event.body?.event?.id && JSON.stringify(destinationIds) === JSON.stringify(expected)) persistedIds.push(event.body.event.id); else missingDeliveryRecords += receivers.length;
    deliveryRecords += deliveries.length;
  }
}
const verificationDurationMs = performance.now() - verificationStarted;
const totalDurationMs = performance.now() - started;
const uniqueAcceptedIds = new Set(accepted).size;
const expectedDeliveryRecords = accepted.length * receivers.length;
const persistencePassed = persistedIds.length === accepted.length && deliveryRecords === expectedDeliveryRecords && missingDeliveryRecords === 0;
const dispatchWithin10Seconds = dispatchDurationMs <= 10000;
const acknowledgementsWithin10Seconds = acknowledgementDurationMs <= 10000;
const passed = accepted.length === 100 && rejected === 0 && networkFailures === 0 && malformedResponses === 0 && uniqueAcceptedIds === 100 && persistencePassed && dispatchWithin10Seconds && acknowledgementsWithin10Seconds;
console.log(JSON.stringify({ requestsSubmitted: 100, accepted: accepted.length, rejected, networkFailures, malformedResponses, statusCounts, diagnostics, dispatchDurationMs: Math.round(dispatchDurationMs), acknowledgementDurationMs: Math.round(acknowledgementDurationMs), verificationDurationMs: Math.round(verificationDurationMs), totalDurationMs: Math.round(totalDurationMs), p50LatencyMs: Math.round(percentile(0.5)), p95LatencyMs: Math.round(percentile(0.95)), maxLatencyMs: Math.round(latencies.at(-1) || 0), uniqueAcceptedIds, persistedEvents: persistedIds.length, expectedDeliveryRecords, deliveryRecords, missingAcceptedEvents: accepted.length - persistedIds.length, missingDeliveryRecords, dispatchWithin10Seconds, acknowledgementsWithin10Seconds, persistencePassed, result: passed ? "PASS" : "FAIL" }, null, 2));
if (!passed) process.exitCode = 1;
