# Holdfast architecture note

## Path

```text
Provider
  │ POST raw bytes
  ▼
Express gateway ── transaction ── Supabase PostgreSQL
  │                              ├─ event
  │                              ├─ one delivery per route
  │                              └─ attempt / incident history
  │ 202 after commit
  ▼
Browser UI                         Worker loop
                                      │ claim due rows
                                      │ FOR UPDATE SKIP LOCKED
                                      ▼
                                  HTTP destination
```

The gateway and worker are separate logical modules in one Node codebase. Drizzle owns the schema and committed migrations. Parameterized SQL is retained for queue claiming, leases, and aggregation where PostgreSQL behavior is part of correctness.

Overview metrics classify original events rather than delivery or attempt rows. The read-only `/api/queue` endpoint exposes active queued, leased, and retrying deliveries without returning payload bodies.

The Playground calls the shared server-side acceptance helper with a selected source ID. Public webhook requests use the same helper after hashing and validating their generated source token. Source-to-destination routes are resolved inside the acceptance transaction, so a source with three routes creates three independent delivery rows before Holdfast acknowledges the event.

## Durable model

An ingestion transaction inserts the original raw request bytes, safe headers, source, and batch metadata, then inserts one delivery row per route. A `202` is returned only after commit. Each delivery has its own status, retry schedule, lease, claim token, cycle, recovery method, and destination. Attempts preserve target, status/error category, response excerpt, duration, and timestamps.

## Worker safety

The worker claims due rows in a short transaction using `FOR UPDATE SKIP LOCKED`, sets a lease and claim token, commits, and only then performs HTTP. Completion is conditional on the claim token. A crash before sending allows lease reclaim. A crash after the receiver processes the request can create a duplicate; this is an intentional at-least-once boundary and is surfaced through stable event/delivery IDs.

The worker has ten in-flight deliveries globally and three per destination per worker process by default. It calculates remaining destination capacity before claiming. A slow or unavailable destination therefore does not hold a healthy destination behind a shared sleep. Request duration is bounded below the lease duration. Retries use accelerated demo delays of 3/6/12 seconds; the production-style schedule is 30/120/300/900/1800/3600 seconds and can be overridden by configuration.

## Failure and recovery

Temporary HTTP failures, network errors, and timeouts are retryable. Permanent HTTP failures are exhausted and actionable. Incidents aggregate distinct affected deliveries and move through `OPEN`, `RECOVERING`, `NEEDS_ATTENTION`, and `RESOLVED`. Replay uses a conditional update from `exhausted` to `queued`, so concurrent replay clicks cannot create duplicate replay cycles. Successful deliveries are not eligible for bulk replay.

## Scale evidence and limits

The measured 100-event local-to-Supabase burst accepted 100/100 requests in 8.77 seconds after changing delivery fan-out to one `INSERT ... SELECT` statement and using a bounded 15-connection application pool. This is evidence for the current environment, not a capacity guarantee. The worker remains capped at ten in-flight sends.

The deployment uses a server-side Supabase PostgreSQL connection string. Direct connections are preferred on IPv6; Supavisor session mode is the IPv4 fallback for this persistent Node process. The browser never receives database credentials.
