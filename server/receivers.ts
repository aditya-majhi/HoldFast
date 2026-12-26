import type { Express } from "express";
import { pool } from "./db.js";
import { receiverBaseUrl } from "./config.js";

export function registerReceiverRoutes(app: Express) {
  app.all("/receiver/:name", async (req, res) => {
    const result = await pool.query(
      "SELECT mode,delay_ms FROM destinations WHERE endpoint=$1",
      [`${receiverBaseUrl}/receiver/${req.params.name}`]
    );
    const destination = result.rows[0];
    if (!destination) return res.sendStatus(404);
    if (destination.delay_ms)
      await new Promise(resolve => setTimeout(resolve, destination.delay_ms));
    if (destination.mode === "unavailable")
      return res.status(503).json({ error: "Receiver unavailable" });
    if (destination.mode === "slow")
      await new Promise(resolve => setTimeout(resolve, 6500));
    return res.json({ received: true, receiver: req.params.name });
  });
}
