import "dotenv/config";
import pg from "pg";
import crypto from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { destinations, routes, sources } from "./schema.js";
import { receiverBaseUrl } from "./config.js";

const { Pool } = pg;
const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5432/holdfast";
export const pool = new Pool({
  connectionString,
  max: Number(process.env.DB_POOL_SIZE ?? 15),
  ssl:
    process.env.DB_SSL === "require"
      ? { rejectUnauthorized: false }
      : undefined,
});
export const db = drizzle(pool);

export async function seedDemo() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const token = process.env.DEMO_SOURCE_TOKEN ?? "demo-source-token-change-me";
    const sourceResult = await client.query("SELECT id FROM sources WHERE name='Store events' LIMIT 1");
    const sourceId = sourceResult.rows[0]?.id ?? crypto.randomUUID();
    if (!sourceResult.rowCount) await client.query("INSERT INTO sources(id,name,token_hash) VALUES($1,$2,$3)", [sourceId, "Store events", crypto.createHash("sha256").update(token).digest("hex")]);
    const defaults = [["Orders API", `${receiverBaseUrl}/receiver/orders`], ["Analytics API", `${receiverBaseUrl}/receiver/analytics`]];
    for (const [name, endpoint] of defaults) {
      const destination = await client.query("SELECT id,kind FROM destinations WHERE name=$1 LIMIT 1", [name]);
      const destinationId = destination.rows[0]?.id ?? crypto.randomUUID();
      if (!destination.rowCount) {
        await client.query("INSERT INTO destinations(id,name,kind,endpoint,mode) VALUES($1,$2,'built-in',$3,'healthy')", [destinationId, name, endpoint]);
        await client.query("INSERT INTO routes(source_id,destination_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [sourceId, destinationId]);
      } else if (destination.rows[0].kind === "built-in") {
        await client.query("UPDATE destinations SET endpoint=$1 WHERE id=$2 AND kind='built-in'", [endpoint, destinationId]);
      }
    }
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export function uuid() {
  return crypto.randomUUID();
}
