import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { pool, uuid } from "./db.js";
import { receiverBaseUrl } from "./config.js";

export const excerpt = (value: unknown) => String(value ?? "").slice(0, 500);
export { getRetrySchedule } from "./retry.js";
const privateHost =
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.|\[::1\])/i;

export function sourceHash(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function validateDestination(
  endpoint: string,
  kind: string,
  approved = false
) {
  if (kind === "built-in")
    return endpoint.startsWith(`${receiverBaseUrl}/receiver/`);
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !privateHost.test(url.hostname)
    );
  } catch {
    return false;
  }
}

export async function validateExternalEndpoint(endpoint: string) {
  if (!validateDestination(endpoint, "external")) return false;
  const hostname = new URL(endpoint).hostname;
  const addresses = net.isIP(hostname) ? [{ address: hostname }] : await dns.lookup(hostname, { all: true });
  return addresses.length > 0 && addresses.every(({ address }) => {
    if (net.isIPv4(address)) {
      const parts = address.split(".").map(Number);
      return parts[0] !== 10 && !(parts[0] === 127) && !(parts[0] === 169 && parts[1] === 254) && !(parts[0] === 192 && parts[1] === 168) && !(parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) && !(parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) && !(parts[0] === 0);
    }
    const normalized = address.toLowerCase();
    return normalized !== "::1" && !normalized.startsWith("fe80:") && !normalized.startsWith("fc") && !normalized.startsWith("fd");
  });
}

export async function syncIncident(destinationId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [destinationId]);
    const incident = (await client.query("SELECT id FROM incidents WHERE destination_id=$1 AND status <> 'RESOLVED' ORDER BY opened_at DESC LIMIT 1 FOR UPDATE", [destinationId])).rows[0];
    if (!incident) { await client.query("COMMIT"); return; }
    const counts = (await client.query("SELECT count(*)::int total, count(*) FILTER (WHERE status='delivered')::int delivered, count(*) FILTER (WHERE status IN ('queued','retrying','leased'))::int active FROM deliveries WHERE incident_id=$1", [incident.id])).rows[0];
    const status = Number(counts.total) > 0 && Number(counts.delivered) === Number(counts.total) ? "RESOLVED" : Number(counts.active) > 0 ? "RECOVERING" : "NEEDS_ATTENTION";
    await client.query("UPDATE incidents SET status=$1, resolved_at=CASE WHEN $1='RESOLVED' THEN now() ELSE NULL END WHERE id=$2", [status, incident.id]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function ensureIncident(destinationId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [destinationId]);
    const current = await client.query("SELECT id FROM incidents WHERE destination_id=$1 AND status <> 'RESOLVED' ORDER BY opened_at DESC LIMIT 1 FOR UPDATE", [destinationId]);
    if (current.rowCount) {
      await client.query("UPDATE incidents SET status='RECOVERING', resolved_at=NULL WHERE id=$1", [current.rows[0].id]);
      await client.query("COMMIT");
      return current.rows[0].id as string;
    }
    const result = await client.query("INSERT INTO incidents(id,destination_id,status) VALUES($1,$2,'RECOVERING') RETURNING id", [uuid(), destinationId]);
    await client.query("COMMIT");
    return result.rows[0]?.id as string | undefined;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function queueReplay(deliveryIds: string[]) {
  if (!deliveryIds.length) return { ids: [], skipped: 0 };
  const result = await pool.query(
    "UPDATE deliveries SET status='queued', retries=0, delivered_at=NULL, next_attempt_at=now(), lease_until=NULL, claim_token=NULL, cycle=cycle+1, recovery_method='manual' WHERE id=ANY($1::uuid[]) AND status='exhausted' RETURNING id,destination_id",
    [deliveryIds]
  );
  for (const destinationId of new Set(result.rows.map(row => row.destination_id))) await syncIncident(destinationId);
  return { ids: result.rows.map(row => row.id), skipped: deliveryIds.length - (result.rowCount ?? 0) };
}

export { crypto, pool, uuid };
