import {
  boolean,
  customType,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const rawBytes = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const sources = pgTable("sources", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const destinations = pgTable("destinations", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  endpoint: text("endpoint").notNull(),
  mode: text("mode").notNull().default("healthy"),
  delayMs: integer("delay_ms").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const routes = pgTable(
  "routes",
  {
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id),
    destinationId: uuid("destination_id")
      .notNull()
      .references(() => destinations.id),
  },
  table => ({ routeKey: unique().on(table.sourceId, table.destinationId) })
);
export const events = pgTable("events", {
  id: uuid("id").primaryKey(),
  sourceId: uuid("source_id")
    .notNull()
    .references(() => sources.id),
  body: rawBytes("body").notNull(),
  headers: jsonb("headers").notNull().default({}),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  batchId: text("batch_id"),
  preset: text("preset"),
});
export const deliveries = pgTable(
  "deliveries",
  {
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    destinationId: uuid("destination_id")
      .notNull()
      .references(() => destinations.id),
    status: text("status").notNull().default("queued"),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    claimToken: uuid("claim_token"),
    cycle: integer("cycle").notNull().default(0),
    retries: integer("retries").notNull().default(0),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    recoveryMethod: text("recovery_method"),
    incidentId: uuid("incident_id"),
  },
  table => ({ deliveryKey: unique().on(table.eventId, table.destinationId) })
);
export const attempts = pgTable("attempts", {
  id: uuid("id").primaryKey(),
  deliveryId: uuid("delivery_id")
    .notNull()
    .references(() => deliveries.id),
  cycle: integer("cycle").notNull(),
  ordinal: integer("ordinal").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  httpStatus: integer("http_status"),
  errorCategory: text("error_category"),
  responseExcerpt: text("response_excerpt"),
  target: text("target").notNull(),
  durationMs: integer("duration_ms"),
});
export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").primaryKey(),
    destinationId: uuid("destination_id")
      .notNull()
      .references(() => destinations.id),
    status: text("status").notNull().default("OPEN"),
    openedAt: timestamp("opened_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  table => ({ activeIncidentKey: uniqueIndex("incidents_active_destination_unique").on(table.destinationId).where(sql`status <> 'RESOLVED'`) })
);

export type Destination = typeof destinations.$inferSelect;
export type Delivery = typeof deliveries.$inferSelect;
