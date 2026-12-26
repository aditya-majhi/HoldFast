import "dotenv/config";
import express from "express";
import cors from "cors";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { pool, seedDemo } from "./db.js";
import { registerApiRoutes } from "./api.js";
import { registerIngestRoute } from "./ingest.js";
import { registerReceiverRoutes } from "./receivers.js";
import { startWorker } from "./worker.js";
import { port } from "./config.js";

const app = express();
const distPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const indexPath = path.join(distPath, "index.html");
app.use(cors());
app.use("/api", express.json({ limit: "256kb" }));
app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, ready: true });
  } catch {
    res.status(503).json({ ok: false, ready: false });
  }
});
registerIngestRoute(app);
registerReceiverRoutes(app);
registerApiRoutes(app);
app.use(express.static(distPath));
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (
    req.path === "/health" ||
    req.path === "/api" ||
    req.path.startsWith("/api/") ||
    req.path.startsWith("/ingest/") ||
    req.path.startsWith("/receiver/")
  ) return next();
  res.sendFile(indexPath, error => {
    if (error) next(error);
  });
});

await seedDemo();
app.listen(port, "0.0.0.0", () =>
  console.log(`Holdfast gateway listening on port ${port}`)
);
startWorker();
