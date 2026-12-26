import { pool, uuid } from "./db.js";
import { destinationConcurrency, globalConcurrency, leaseDurationSeconds, pollingIntervalMs, requestTimeoutMs } from "./config.js";
import { ensureIncident, excerpt, syncIncident, validateExternalEndpoint } from "./runtime.js";
import { getRetrySchedule, retryDelay } from "./retry.js";

let pollInProgress = false;
let activeCount = 0;
let workerTimer: ReturnType<typeof setInterval> | undefined;

type Outcome = { status?: number; category?: string; response: string; retryable: boolean };

async function readResponseExcerpt(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < 4096) {
    const next = await reader.read();
    if (next.done) break;
    chunks.push(next.value);
    size += next.value.byteLength;
    if (size >= 4096) { await reader.cancel(); break; }
  }
  return new TextDecoder().decode(Buffer.concat(chunks.map(chunk => Buffer.from(chunk)))).slice(0, 4096);
}

async function persistOutcome(delivery: any, outcome: Outcome, started: number) {
  const schedule = getRetrySchedule();
  const isSuccess = Boolean(outcome.status && outcome.status >= 200 && outcome.status < 300);
  const retry = !isSuccess && outcome.retryable && delivery.retries < schedule.length;
  const delay = retryDelay(delivery.retries, schedule);
  const attemptId = uuid();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("UPDATE deliveries SET status=$1, retries=retries+$2, next_attempt_at=now()+($3 || ' seconds')::interval, delivered_at=CASE WHEN $1='delivered' THEN now() ELSE delivered_at END, lease_until=NULL, claim_token=NULL WHERE id=$4 AND claim_token=$5 RETURNING id", [isSuccess ? "delivered" : retry ? "retrying" : "exhausted", isSuccess ? 0 : 1, isSuccess ? 0 : retry ? delay : 0, delivery.id, delivery.claim_token]);
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      console.warn(`[worker] stale completion ignored for delivery ${delivery.id}`);
      return { persisted: false, retry };
    }
    await client.query("INSERT INTO attempts(id,delivery_id,cycle,ordinal,started_at,ended_at,http_status,error_category,response_excerpt,target,duration_ms) VALUES($1,$2,$3,$4,to_timestamp($5/1000.0),now(),$6,$7,$8,$9,$10)", [attemptId, delivery.id, delivery.cycle, delivery.retries + 1, started, outcome.status ?? null, outcome.category ?? null, excerpt(outcome.response), delivery.target ?? "unknown", Date.now() - started]);
    await client.query("COMMIT");
    return { persisted: true, retry };
  } catch (error) { await client.query("ROLLBACK"); console.error(`[worker] outcome persistence failed for delivery ${delivery.id}`, error); return { persisted: false, retry }; }
  finally { client.release(); }
}

export async function deliver(delivery: any) {
  activeCount++;
  const started = Date.now();
  try {
    const destination = (await pool.query("SELECT * FROM destinations WHERE id=$1", [delivery.destination_id])).rows[0];
    const event = (await pool.query("SELECT body FROM events WHERE id=$1", [delivery.event_id])).rows[0];
    delivery.target = destination.endpoint;
    let outcome: Outcome;
    try {
      if (destination.kind === "external" && !(await validateExternalEndpoint(destination.endpoint))) {
        outcome = { response: "Outbound endpoint rejected by safety policy", category: "outbound_policy", retryable: false };
      } else {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
      try {
        const response = await fetch(destination.endpoint, { method: "POST", body: event.body, redirect: "error", headers: { "content-type": "application/json", "x-holdfast-event-id": delivery.event_id, "x-holdfast-delivery-id": delivery.id }, signal: controller.signal });
        const responseBody = await readResponseExcerpt(response);
        outcome = { status: response.status, response: responseBody, category: response.ok ? undefined : response.status === 429 || response.status >= 500 ? "retryable_http" : "permanent_http", retryable: !response.ok && (response.status === 429 || response.status >= 500) };
      } finally { clearTimeout(timeout); }
      }
    } catch (error) { outcome = { response: "", category: (error as Error).name === "AbortError" ? "timeout_unknown" : "network_error", retryable: true }; }
    const result = await persistOutcome(delivery, outcome, started);
    if (result.persisted && !outcome.status?.toString().startsWith("2")) {
      const incidentId = await ensureIncident(delivery.destination_id);
      if (incidentId) await pool.query("UPDATE deliveries SET incident_id=$1 WHERE id=$2 AND status <> 'delivered'", [incidentId, delivery.id]);
    }
    if (result.persisted) await syncIncident(delivery.destination_id);
  } catch (error) { console.error(`[worker] delivery processing failed for ${delivery.id}`, error); }
  finally { activeCount--; }
}

export async function workOnce() {
  if (pollInProgress || activeCount >= globalConcurrency) return;
  pollInProgress = true;
  const slots = globalConcurrency - activeCount;
  let client: any;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const claimed = await client.query(`WITH active_counts AS (SELECT destination_id, count(*)::int active_count FROM deliveries WHERE status='leased' AND lease_until > now() GROUP BY destination_id), locked AS (SELECT v.*, GREATEST($2 - COALESCE(ac.active_count, 0), 0)::int destination_capacity FROM deliveries v LEFT JOIN active_counts ac ON ac.destination_id=v.destination_id WHERE ((v.status IN ('queued','retrying') AND v.next_attempt_at <= now()) OR (v.status='leased' AND v.lease_until < now())) AND GREATEST($2 - COALESCE(ac.active_count, 0), 0) > 0 ORDER BY v.next_attempt_at, v.id FOR UPDATE OF v SKIP LOCKED), ranked AS (SELECT id, status old_status, destination_capacity, row_number() OVER (PARTITION BY destination_id ORDER BY next_attempt_at, id) destination_rank FROM locked), picked AS (SELECT id,old_status FROM ranked WHERE destination_rank <= destination_capacity ORDER BY id LIMIT $1) UPDATE deliveries v SET status='leased', lease_until=now()+($3 || ' seconds')::interval, claim_token=gen_random_uuid() FROM picked WHERE v.id=picked.id RETURNING v.*, picked.old_status`, [slots, destinationConcurrency, leaseDurationSeconds]);
    await client.query("COMMIT");
    const reclaimed = claimed.rows.filter((row: any) => row.old_status === "leased");
    if (reclaimed.length) await pool.query("INSERT INTO attempts(id,delivery_id,cycle,ordinal,started_at,ended_at,error_category,response_excerpt,target,duration_ms) SELECT gen_random_uuid(),v.id,v.cycle,v.retries+1,now(),now(),'lease_expired','Previous worker lease expired before completion',d.endpoint,0 FROM deliveries v JOIN destinations d ON d.id=v.destination_id WHERE v.id=ANY($1::uuid[])", [reclaimed.map((row: any) => row.id)]);
    for (const delivery of claimed.rows) void deliver(delivery);
  } catch (error) { if (client) await client.query("ROLLBACK").catch(() => undefined); console.error("[worker] polling failed", error); }
  finally { client?.release(); pollInProgress = false; }
}

export function startWorker() {
  if (workerTimer) return workerTimer;
  workerTimer = setInterval(() => void workOnce(), pollingIntervalMs);
  return workerTimer;
}
