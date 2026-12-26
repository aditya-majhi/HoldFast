import type { Express } from "express";
import express from "express";
import { pool, uuid } from "./db.js";
import { sourceHash } from "./runtime.js";
import { ingestDiagnostics } from "./config.js";

export async function acceptEvent(sourceId: string, body: Buffer, headers: Record<string, string>, batchId: string | null, preset: string | null) {
  const started = performance.now();
  const acquisitionStarted = performance.now();
  const client = await pool.connect();
  const acquisitionMs = performance.now() - acquisitionStarted;
  try {
    const transactionStarted = performance.now();
    await client.query("BEGIN");
    const eventId = uuid();
    await client.query("INSERT INTO events(id,source_id,body,headers,batch_id,preset) VALUES($1,$2,$3,$4,$5,$6)", [eventId, sourceId, body, headers, batchId, preset]);
    const deliveries = await client.query("INSERT INTO deliveries(id,event_id,destination_id) SELECT gen_random_uuid(),$1,destination_id FROM routes WHERE source_id=$2 RETURNING id", [eventId, sourceId]);
    if (!deliveries.rowCount) { await client.query("ROLLBACK"); throw new Error("Source has no destinations"); }
    await client.query("COMMIT");
    if (ingestDiagnostics) console.info(JSON.stringify({ type: "ingest", sourceId, connectionWaitMs: Math.round(acquisitionMs), transactionMs: Math.round(performance.now() - transactionStarted), totalMs: Math.round(performance.now() - started), poolWaiting: pool.waitingCount, poolTotal: pool.totalCount, poolIdle: pool.idleCount, deliveries: deliveries.rowCount }));
    return { eventId, deliveries: deliveries.rowCount };
  } catch (error) { await client.query("ROLLBACK").catch(() => undefined); throw error; }
  finally { client.release(); }
}

export function registerIngestRoute(app: Express) {
  app.post("/ingest/:token", express.raw({ type: "*/*", limit: "256kb" }), async (req, res) => {
    const lookupStarted = performance.now();
    const source = await pool.query("SELECT id FROM sources WHERE token_hash=$1 AND enabled=true", [sourceHash(req.params.token)]);
    const sourceLookupMs = performance.now() - lookupStarted;
    const sourceId = source.rows[0]?.id as string | undefined;
    if (!sourceId) return res.status(401).json({ error: "Unknown source" });
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
    try {
      const result = await acceptEvent(sourceId, body, { "content-type": req.get("content-type") ?? "", "user-agent": req.get("user-agent") ?? "" }, req.get("x-holdfast-batch") ?? null, req.get("x-holdfast-preset") ?? null);
      if (ingestDiagnostics) console.info(JSON.stringify({ type: "ingest_lookup", sourceId, sourceLookupMs: Math.round(sourceLookupMs) }));
      return res.status(202).json(result);
    } catch (error) { return res.status((error as Error).message === "Source has no destinations" ? 409 : 503).json({ error: (error as Error).message === "Source has no destinations" ? (error as Error).message : "Event was not stored" }); }
  });
}
