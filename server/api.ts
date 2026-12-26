import type { Express } from "express";
import { pool, crypto, uuid } from "./runtime.js";
import { getRetrySchedule, queueReplay, validateDestination, validateExternalEndpoint } from "./runtime.js";
import { publicBaseUrl, receiverBaseUrl } from "./config.js";
import { acceptEvent } from "./ingest.js";

const asBody = (body: any) => (Buffer.isBuffer(body) ? body.toString() : body);

export function registerApiRoutes(app: Express) {
  app.get("/api/overview", async (_req, res) => {
    const [destinations, counts, recent, incidents] = await Promise.all([
      pool.query(
        "SELECT d.id,d.name,d.kind,d.mode,d.endpoint, (SELECT count(*)::int FROM deliveries v WHERE v.destination_id=d.id AND v.status IN ('queued','retrying','leased')) backlog, (SELECT count(*)::int FROM deliveries v WHERE v.destination_id=d.id AND v.status='exhausted') attention, (SELECT count(*)::int FROM deliveries v WHERE v.destination_id=d.id AND v.status='delivered') delivered, (SELECT a.started_at FROM attempts a JOIN deliveries v ON v.id=a.delivery_id WHERE v.destination_id=d.id ORDER BY a.started_at DESC,a.id DESC LIMIT 1) last_attempt, (SELECT a.http_status FROM attempts a JOIN deliveries v ON v.id=a.delivery_id WHERE v.destination_id=d.id ORDER BY a.started_at DESC,a.id DESC LIMIT 1) last_status FROM destinations d ORDER BY d.name"
      ),
      pool.query(
        "SELECT count(*)::int events, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deliveries v WHERE v.event_id=e.id AND v.status='exhausted'))::int attention, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deliveries v WHERE v.event_id=e.id AND v.status IN ('queued','retrying','leased')) AND NOT EXISTS (SELECT 1 FROM deliveries v WHERE v.event_id=e.id AND v.status='exhausted'))::int pending, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deliveries v WHERE v.event_id=e.id) AND NOT EXISTS (SELECT 1 FROM deliveries v WHERE v.event_id=e.id AND v.status <> 'delivered'))::int delivered FROM events e"
      ),
      pool.query(
        "SELECT e.id,e.body,e.received_at,s.name source, count(v.id)::int total, count(v.id) FILTER (WHERE v.status='delivered')::int delivered FROM events e JOIN sources s ON s.id=e.source_id LEFT JOIN deliveries v ON v.event_id=e.id GROUP BY e.id,s.name ORDER BY e.received_at DESC LIMIT 12"
      ),
      pool.query(
        "SELECT i.id,i.status,i.opened_at,i.resolved_at,d.name destination, (SELECT count(*)::int FROM deliveries v WHERE v.incident_id=i.id) affected, (SELECT count(*)::int FROM deliveries v WHERE v.incident_id=i.id AND v.status='delivered' AND v.recovery_method IS DISTINCT FROM 'manual') automatic, (SELECT count(*)::int FROM deliveries v WHERE v.incident_id=i.id AND v.status='delivered' AND v.recovery_method='manual') manual, (SELECT count(*)::int FROM deliveries v WHERE v.incident_id=i.id AND v.status <> 'delivered') unresolved FROM incidents i JOIN destinations d ON d.id=i.destination_id WHERE i.status <> 'RESOLVED' OR i.opened_at > now()-interval '7 days' ORDER BY i.opened_at DESC LIMIT 10"
      ),
    ]);
    res.json({
      destinations: destinations.rows,
      counts: counts.rows[0],
      recent: recent.rows.map(row => ({ ...row, body: asBody(row.body) })),
      incidents: incidents.rows,
      retrySchedule: getRetrySchedule(),
    });
  });

  app.get("/api/connections", async (_req, res) => {
    const [sources, destinations, routes] = await Promise.all([
      pool.query("SELECT id,name,created_at FROM sources ORDER BY created_at"),
      pool.query(
        "SELECT id,name,kind,endpoint,mode FROM destinations ORDER BY name"
      ),
      pool.query("SELECT source_id,destination_id FROM routes"),
    ]);
    res.json({
      sources: sources.rows,
      destinations: destinations.rows,
      routes: routes.rows,
    });
  });

  app.get("/api/events", async (req, res) => {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const requestedLimit = Number(req.query.limit) || 25;
    const limit = [25, 50, 100].includes(requestedLimit) ? requestedLimit : 25;
    const search = String(req.query.search ?? "").trim();
    const status = String(req.query.status ?? "all");
    const destination = String(req.query.destination ?? "").trim();
    const source = String(req.query.source ?? "").trim();
    const values: unknown[] = [];
    const param = (value: unknown) => { values.push(value); return `$${values.length}`; };
    const baseConditions = ["true"];
    if (search) { const p = param(`%${search}%`); baseConditions.push(`(e.id::text ILIKE ${p} OR COALESCE(e.preset,'') ILIKE ${p} OR s.name ILIKE ${p})`); }
    if (source) { const p = param(`%${source}%`); baseConditions.push(`s.name ILIKE ${p}`); }
    if (destination) { const p = param(`%${destination}%`); baseConditions.push(`EXISTS (SELECT 1 FROM deliveries fd JOIN destinations fdd ON fdd.id=fd.destination_id WHERE fd.event_id=e.id AND fdd.name ILIKE ${p})`); }
    const baseValueCount = values.length;
    const conditions = [...baseConditions];
    if (status === "attention") conditions.push("EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status='exhausted')");
    if (status === "recovering") conditions.push("EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status IN ('queued','retrying','leased')) AND NOT EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status='exhausted')");
    if (status === "delivered") conditions.push("EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id) AND NOT EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status <> 'delivered')");
    const where = conditions.join(" AND ");
    const filterCounts = await pool.query(`SELECT count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status='exhausted'))::int attention, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status IN ('queued','retrying','leased')) AND NOT EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status='exhausted'))::int recovering, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id) AND NOT EXISTS (SELECT 1 FROM deliveries fs WHERE fs.event_id=e.id AND fs.status <> 'delivered'))::int delivered, count(*)::int all FROM events e JOIN sources s ON s.id=e.source_id WHERE ${baseConditions.join(" AND ")}`, values.slice(0, baseValueCount));
    const countResult = await pool.query(`SELECT count(*)::int total FROM events e JOIN sources s ON s.id=e.source_id WHERE ${where}`, values);
    const total = countResult.rows[0].total as number;
    const offsetParam = param((page - 1) * limit); const limitParam = param(limit);
    const result = await pool.query(`SELECT e.id,e.received_at,e.body,e.preset,s.name source, COALESCE(json_agg(json_build_object('id',v.id,'destination',d.name,'status',v.status,'retries',v.retries)) FILTER (WHERE v.id IS NOT NULL),'[]') deliveries FROM events e JOIN sources s ON s.id=e.source_id LEFT JOIN deliveries v ON v.event_id=e.id LEFT JOIN destinations d ON d.id=v.destination_id WHERE ${where} GROUP BY e.id,s.name ORDER BY e.received_at DESC,e.id DESC LIMIT ${limitParam} OFFSET ${offsetParam}`, values);
    res.json({ events: result.rows.map(row => ({ ...row, body: asBody(row.body) })), pagination: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) }, filterCounts: filterCounts.rows[0], filters: { status, search, destination, source } });
  });

  app.get("/api/queue", async (req, res) => {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = [25, 50, 100].includes(Number(req.query.limit)) ? Number(req.query.limit) : 25;
    const status = String(req.query.status ?? "all");
    const destination = String(req.query.destination ?? "").trim();
    const values: unknown[] = [];
    const conditions = ["v.status IN ('queued','leased','retrying')"];
    if (status === "waiting") conditions.push("v.status='queued'");
    if (status === "sending") conditions.push("v.status='leased'");
    if (status === "retrying") conditions.push("v.status='retrying'");
    if (destination) { values.push(`%${destination}%`); conditions.push(`d.name ILIKE $${values.length}`); }
    const where = conditions.join(" AND ");
    const count = await pool.query(`SELECT count(*)::int total FROM deliveries v JOIN destinations d ON d.id=v.destination_id WHERE ${where}`, values);
    const total = count.rows[0].total as number;
    values.push(limit, (page - 1) * limit);
    const rows = await pool.query(`SELECT v.id,v.event_id,e.received_at,s.name source,d.name destination,v.status,v.retries,v.cycle,v.next_attempt_at,v.recovery_method FROM deliveries v JOIN events e ON e.id=v.event_id JOIN sources s ON s.id=e.source_id JOIN destinations d ON d.id=v.destination_id WHERE ${where} ORDER BY v.next_attempt_at,v.id LIMIT $${values.length - 1} OFFSET $${values.length}`, values);
    const counts = await pool.query("SELECT count(*) FILTER (WHERE status='queued')::int waiting,count(*) FILTER (WHERE status='leased')::int sending,count(*) FILTER (WHERE status='retrying')::int retrying FROM deliveries WHERE status IN ('queued','leased','retrying')");
    res.json({ deliveries: rows.rows, counts: counts.rows[0], pagination: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) } });
  });

  app.get("/api/events/:id", async (req, res) => {
    const event = await pool.query(
      "SELECT e.*,s.name source FROM events e JOIN sources s ON s.id=e.source_id WHERE e.id=$1",
      [req.params.id]
    );
    if (!event.rowCount) return res.sendStatus(404);
    const deliveries = await pool.query(
      "SELECT v.*,d.name destination,d.endpoint FROM deliveries v JOIN destinations d ON d.id=v.destination_id WHERE v.event_id=$1",
      [req.params.id]
    );
    const attempts = await pool.query(
      "SELECT * FROM attempts WHERE delivery_id = ANY($1::uuid[]) ORDER BY started_at",
      [deliveries.rows.map(row => row.id)]
    );
    res.json({
      event: { ...event.rows[0], body: asBody(event.rows[0].body) },
      deliveries: deliveries.rows.map(row => ({
        ...row,
        attempts: attempts.rows.filter(
          attempt => attempt.delivery_id === row.id
        ),
      })),
    });
  });

  app.get("/api/incidents/:id", async (req, res) => {
    const incident = await pool.query(
      "SELECT i.*,d.name destination,d.endpoint FROM incidents i JOIN destinations d ON d.id=i.destination_id WHERE i.id=$1",
      [req.params.id]
    );
    if (!incident.rowCount) return res.sendStatus(404);
    const deliveries = await pool.query(
      "SELECT v.id,v.status,v.retries,v.recovery_method,v.event_id,e.received_at,e.body FROM deliveries v JOIN events e ON e.id=v.event_id WHERE v.incident_id=$1 ORDER BY e.received_at",
      [req.params.id]
    );
    const counts = {
      affected: deliveries.rowCount,
      automatic: deliveries.rows.filter(
        row => row.status === "delivered" && row.recovery_method !== "manual"
      ).length,
      manual: deliveries.rows.filter(
        row => row.status === "delivered" && row.recovery_method === "manual"
      ).length,
      unresolved: deliveries.rows.filter(row => row.status !== "delivered")
        .length,
    };
    res.json({
      incident: incident.rows[0],
      counts,
      deliveries: deliveries.rows.map(row => ({
        ...row,
        body: asBody(row.body),
      })),
    });
  });

  app.post("/api/playground/send", async (req, res) => {
    const count = Math.min(Math.max(Number(req.body.count) || 1, 1), 100);
    const preset = String(req.body.preset || "stripe");
    const requestedSourceId = String(req.body.sourceId || "");
    const source = requestedSourceId ? await pool.query("SELECT id,name FROM sources WHERE id=$1 AND enabled=true", [requestedSourceId]) : await pool.query("SELECT id,name FROM sources WHERE name='Store events' AND enabled=true LIMIT 1");
    const sourceId = source.rows[0]?.id as string | undefined;
    if (!sourceId) return res.status(400).json({ error: "Choose an enabled source" });
    const batch = uuid();
    const started = Date.now();
    const suppliedPayload = req.body.payload && typeof req.body.payload === "object" ? req.body.payload : null;
    const results = await Promise.allSettled(Array.from({ length: count }, (_, index) => acceptEvent(sourceId, Buffer.from(JSON.stringify(suppliedPayload || { id: `${batch}-${index + 1}`, type: preset === "custom" ? "order.updated" : `${preset}.event`, created: new Date().toISOString(), data: { order: `order_${index + 1}`, amount: 4200 } })), { "content-type": "application/json", "user-agent": "Holdfast Playground" }, batch, preset)));
    res.json({
      batch,
      sourceId,
      accepted: results.filter(result => result.status === "fulfilled").length,
      rejected: results.filter(result => result.status === "rejected").length,
      deliveriesCreated: results.reduce((sum, result) => sum + (result.status === "fulfilled" ? result.value.deliveries : 0), 0),
      durationMs: Date.now() - started,
      eventIds: results.flatMap(result => result.status === "fulfilled" ? [result.value.eventId] : []),
    });
  });

  app.post("/api/demo/receivers/:id/mode", async (req, res) => {
    const mode = ["healthy", "unavailable", "slow"].includes(req.body.mode)
      ? req.body.mode
      : "healthy";
    await pool.query("UPDATE destinations SET mode=$1 WHERE id=$2", [
      mode,
      req.params.id,
    ]);
    res.json({ ok: true, mode });
  });
  app.post("/api/demo/receivers/reset", async (_req, res) => {
    await pool.query("UPDATE destinations SET mode='healthy' WHERE kind='built-in'");
    res.json({ ok: true, mode: "healthy" });
  });
  app.post("/api/replay", async (req, res) => {
    const ids = Array.isArray(req.body.deliveryIds)
      ? req.body.deliveryIds
      : [];
    if (ids.length > 1000) return res.status(413).json({ error: "Replay selection is limited to 1000 deliveries per request" });
    const result = await queueReplay(ids);
    res.json({ queued: result.ids.length, skipped: result.skipped, deliveryIds: result.ids });
  });
  app.get("/api/replay/preview", async (_req, res) => {
    const result = await pool.query("SELECT count(DISTINCT event_id)::int events,count(*)::int deliveries,COALESCE(array_agg(DISTINCT d.name),'{}') destinations FROM deliveries v JOIN destinations d ON d.id=v.destination_id WHERE v.status='exhausted'");
    res.json(result.rows[0]);
  });
  app.post("/api/replay/all", async (_req, res) => {
    const ids = (await pool.query("SELECT id FROM deliveries WHERE status='exhausted'")).rows.map(row => row.id);
    const result = await queueReplay(ids);
    res.json({ queued: result.ids.length, skipped: result.skipped });
  });
  app.post("/api/replay/selected/preview", async (req, res) => {
    const eventIds = Array.isArray(req.body.eventIds) ? req.body.eventIds : [];
    const result = await pool.query("SELECT count(DISTINCT event_id)::int events,count(*)::int deliveries,COALESCE(array_agg(DISTINCT d.name),'{}') destinations FROM deliveries v JOIN destinations d ON d.id=v.destination_id WHERE v.event_id=ANY($1::uuid[]) AND v.status='exhausted'", [eventIds]);
    res.json(result.rows[0]);
  });
  app.post("/api/replay/selected", async (req, res) => {
    const eventIds = Array.isArray(req.body.eventIds) ? req.body.eventIds : [];
    const ids = (await pool.query("SELECT id FROM deliveries WHERE event_id=ANY($1::uuid[]) AND status='exhausted'", [eventIds])).rows.map(row => row.id);
    const result = await queueReplay(ids);
    res.json({ queued: result.ids.length, skipped: result.skipped });
  });
  app.post("/api/incidents/:id/replay", async (req, res) => {
    const requested = Array.isArray(req.body.deliveryIds)
      ? req.body.deliveryIds
      : [];
    if (requested.length > 1000) return res.status(413).json({ error: "Replay selection is limited to 1000 deliveries per request" });
    const eligible = (
      await pool.query(
        "SELECT id FROM deliveries WHERE incident_id=$1 AND status='exhausted' AND ($2::uuid[] IS NULL OR id=ANY($2::uuid[]))",
        [req.params.id, requested.length ? requested : null]
      )
    ).rows.map(row => row.id);
    const result = await queueReplay(eligible);
    res.json({ queued: result.ids.length, skipped: result.skipped, deliveryIds: result.ids });
  });
  app.post("/api/sources", async (req, res) => {
    const name = String(req.body.name || "")
      .trim()
      .slice(0, 80);
    if (!name)
      return res.status(400).json({ error: "Source name is required" });
    const token = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
    const id = uuid();
    const destinationIds = Array.isArray(req.body.destinationIds) ? req.body.destinationIds.slice(0, 20) : [];
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("INSERT INTO sources(id,name,token_hash) VALUES($1,$2,$3)", [id, name, crypto.createHash("sha256").update(token).digest("hex")]);
      for (const destinationId of destinationIds) await client.query("INSERT INTO routes(source_id,destination_id) SELECT $1,id FROM destinations WHERE id=$2 ON CONFLICT DO NOTHING", [id, destinationId]);
      await client.query("COMMIT");
      res.status(201).json({ id, name, incomingUrl: `${publicBaseUrl}/ingest/${token}`, connected: destinationIds.length });
    } catch { await client.query("ROLLBACK"); res.status(503).json({ error: "Source was not created; no partial source was saved" }); }
    finally { client.release(); }
  });
  app.post("/api/destinations", async (req, res) => {
    const name = String(req.body.name || "")
      .trim()
      .slice(0, 80);
    const sourceId = String(req.body.sourceId || "").trim();
    const kind = req.body.kind === "external" ? "external" : "built-in";
    const requestedEndpoint = String(req.body.endpoint || "").trim();
    const receiverName = `receiver-${uuid().slice(0, 12)}`;
    const endpoint = kind === "built-in" && !requestedEndpoint ? `${receiverBaseUrl}/receiver/${receiverName}` : requestedEndpoint;
    const endpointValid = kind === "external" ? await validateExternalEndpoint(endpoint).catch(() => false) : validateDestination(endpoint, kind);
    if (!name || !sourceId || !endpointValid)
      return res
        .status(400)
        .json({ error: kind === "external" ? "Use a public HTTPS endpoint without credentials" : "Choose a source and use a valid built-in receiver" });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const source = await client.query("SELECT id,name FROM sources WHERE id=$1 AND enabled=true", [sourceId]);
      if (!source.rowCount) { await client.query("ROLLBACK"); return res.status(400).json({ error: "Choose an enabled source" }); }
      const id = uuid();
      await client.query("INSERT INTO destinations(id,name,kind,endpoint) VALUES($1,$2,$3,$4)", [id, name, kind, endpoint]);
      await client.query("INSERT INTO routes(source_id,destination_id) VALUES($1,$2)", [sourceId, id]);
      await client.query("COMMIT");
      res.status(201).json({ id, name, endpoint, kind, sourceId, connected: true });
    } catch (error) {
      await client.query("ROLLBACK");
      res.status(503).json({ error: "Destination was not connected; no partial destination was saved" });
    } finally { client.release(); }
  });
  app.post("/api/routes", async (req, res) => {
    const sourceId = String(req.body.sourceId || "");
    const destinationIds = Array.isArray(req.body.destinationIds)
      ? req.body.destinationIds.slice(0, 20)
      : [];
    if (!sourceId || !destinationIds.length)
      return res
        .status(400)
        .json({ error: "Choose a source and at least one destination" });
    for (const destinationId of destinationIds)
      await pool.query(
        "INSERT INTO routes(source_id,destination_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [sourceId, destinationId]
      );
    res.status(201).json({ connected: destinationIds.length });
  });
  app.delete("/api/routes", async (req, res) => {
    const sourceId = String(req.body.sourceId || "");
    const destinationId = String(req.body.destinationId || "");
    if (!sourceId || !destinationId) return res.status(400).json({ error: "Source and destination are required" });
    const result = await pool.query("DELETE FROM routes WHERE source_id=$1 AND destination_id=$2", [sourceId, destinationId]);
    res.json({ disconnected: Boolean(result.rowCount) });
  });
}
