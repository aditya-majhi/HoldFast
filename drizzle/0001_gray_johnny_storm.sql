ALTER TABLE "incidents" DROP CONSTRAINT IF EXISTS "incidents_destination_id_status_unique";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "incidents_active_destination_unique" ON "incidents" USING btree ("destination_id") WHERE status <> 'RESOLVED';
