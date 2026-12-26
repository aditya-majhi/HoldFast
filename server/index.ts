import "dotenv/config";
import express from "express";
import cors from "cors";
import { seedDemo } from "./db.js";
import { registerApiRoutes } from "./api.js";
import { registerIngestRoute } from "./ingest.js";
import { registerReceiverRoutes } from "./receivers.js";
import { startWorker } from "./worker.js";
import { port } from "./config.js";

const app = express();
app.use(cors());
app.use("/api", express.json({ limit: "256kb" }));
registerIngestRoute(app);
registerReceiverRoutes(app);
registerApiRoutes(app);

await seedDemo();
app.listen(port, () =>
  console.log(`Holdfast gateway listening on http://localhost:${port}`)
);
startWorker();
