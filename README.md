# Holdfast

Holdfast is a webhook reliability and recovery system. It sits between webhook providers and receiving applications, durably stores incoming events, creates independent destination deliveries, retries temporary failures, records HTTP attempts, and supports manual recovery after automatic retries stop.

The primary workflow is event-centric: Riya can see which original events need attention, which destinations failed, and whether recovery is active. Playground traffic and incoming webhook traffic use the same source, routing, persistence, worker, retry, attempt-history, incident, and replay pipeline.

## Evaluate the built-in demo

The application includes a zero-configuration demonstration environment:

- `Store events` is connected to `Orders API` and `Analytics API`.
- Both built-in receivers start healthy in a newly initialized database.
- Playground provides synthetic Stripe, Shopify, GitHub, and custom JSON payloads.
- Built-in receivers support `Healthy`, `503 Unavailable`, and `Slow receiver` modes.
- Events, deliveries, attempts, incidents, the delivery queue, and replay are visible in the UI.

Suggested walkthrough:

1. Open Playground and select `Store events`.
2. Send one Stripe event and inspect the two independent deliveries.
3. Set one built-in receiver to `503 Unavailable` and send another event.
4. Restore the receiver to `Healthy` before retries exhaust and observe automatic recovery.
5. Leave it unavailable until retries stop, open `Needs attention`, restore it, and replay the failed delivery.
6. Send several events during an outage and use `Replay selected` or `Replay all failed`.

Successful destinations are not replayed when another destination failed.

## Custom webhook workflow

In Connections, create an incoming source and copy the generated URL. Connect one or more destinations to that source, then configure the URL in the webhook provider.

```bash
curl -X POST "http://localhost:3001/ingest/<generated-token>" \
  -H "content-type: application/json" \
  -d '{"type":"custom.event","data":{"demo":true}}'
```

```powershell
$body = @{ type = "custom.event"; data = @{ demo = $true } } | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3001/ingest/<generated-token>" `
  -ContentType "application/json" -Body $body
```

Incoming source tokens are generated randomly and stored as hashes. The generated URL uses `PUBLIC_BASE_URL`; the raw token is shown only when the source is created.

## How it works

```mermaid
flowchart LR
  P[Webhook provider or Playground] --> I[Holdfast ingestion]
  I --> DB[(PostgreSQL event and delivery records)]
  I --> A[HTTP 202 after commit]
  DB --> W[Background worker]
  W --> D1[Orders API]
  W --> D2[Other destinations]
  W --> R[Retry or manual recovery]
```

- **Event**: one original incoming webhook stored by Holdfast.
- **Delivery**: one event-to-destination responsibility.
- **Attempt**: one HTTP request made for a delivery.

One event routed to two destinations creates one event and two delivery records. Retries add attempts; they do not create additional original events.

Holdfast returns `202` only after the event and its delivery records are committed. Delivery is durable and at-least-once. Ambiguous HTTP outcomes or worker interruption can result in duplicate receiver processing. Outgoing requests include stable `x-holdfast-event-id` and `x-holdfast-delivery-id` headers; receivers should implement idempotency where appropriate. Exactly-once processing is not claimed.

## Technology

React, TypeScript, Vite, Node.js, Express, PostgreSQL, Drizzle ORM, and Vitest. Supabase can provide the managed PostgreSQL database through a server-side connection string. PostgreSQL stores the durable delivery queue, leases, retry timing, and incident state.

## Local development

Requirements: a current Node.js release compatible with the repository dependencies and a PostgreSQL-compatible database. A Supabase PostgreSQL project can be used for local development.

```powershell
git clone <repository-url>
Set-Location Holdfast
npm ci
Copy-Item .env.example .env
# Set DATABASE_URL and other required values in .env.
npm run db:migrate
npm run dev:server
```

In a second terminal:

```powershell
npm run dev:client
```

Open `http://localhost:5173`. The API and built-in receivers use port `3001` by default.

Production build and start:

```powershell
npm run build
npm run start
```

Apply migrations explicitly with `npm run db:migrate`. Automated tests must use a separate database and must not modify demonstration data.

## Environment variables

| Variable | Purpose | Required | Default |
|---|---|---:|---|
| `DATABASE_URL` | Server-side PostgreSQL connection string | Yes | Local PostgreSQL fallback exists in code |
| `DB_SSL` | Enables PostgreSQL SSL when set to `require` | No | Disabled |
| `DB_POOL_SIZE` | PostgreSQL pool maximum | No | `15` |
| `PORT` | Express API and receiver port | No | `3001` |
| `RECEIVER_BASE_URL` | Base URL for built-in controlled receivers | No | `http://localhost:<PORT>` |
| `INGEST_BASE_URL` | Fallback base for generated public URL configuration | No | `http://localhost:<PORT>` |
| `PUBLIC_BASE_URL` | Base URL used in generated incoming webhook URLs | No | `INGEST_BASE_URL` |
| `DEMO_SOURCE_TOKEN` | Token used to initialize the default demo source | No | Development placeholder |
| `RETRY_PROFILE` | Retry profile selector | No | `demo` |
| `RETRY_SCHEDULE_SECONDS` | Comma-separated retry delays overriding the profile | No | Empty |
| `WORKER_GLOBAL_CONCURRENCY` | Maximum in-flight deliveries per worker process | No | `10` |
| `WORKER_DESTINATION_CONCURRENCY` | Maximum active deliveries per destination per worker process | No | `3` |
| `WORKER_REQUEST_TIMEOUT_MS` | Outbound request timeout | No | `5000` |
| `WORKER_LEASE_SECONDS` | Delivery lease duration | No | `12` |
| `WORKER_POLL_INTERVAL_MS` | Worker polling interval | No | `1000` |
| `INGEST_DIAGNOSTICS` | Enables safe ingestion timing and pool diagnostics | No | `false` |

External HTTPS destinations are configured in Connections and stored in PostgreSQL. The server rejects malformed, credential-bearing, non-HTTPS, local, and private-network endpoints, disables redirects, bounds response reads, and applies timeouts. Full DNS-rebinding-resistant socket pinning is outside this take-home scope.

## Retry and event semantics

The default demo schedule retries after `3`, `6`, and `12` seconds following the initial attempt. The production-style profile is `30`, `120`, `300`, `900`, `1800`, and `3600` seconds. These are configurable through `RETRY_PROFILE` or `RETRY_SCHEDULE_SECONDS`.

Overview and Events classify each original event once:

- **Needs attention**: at least one delivery is exhausted.
- **In progress**: at least one delivery is queued, leased, or retrying, and none are exhausted.
- **Fully delivered**: every associated delivery succeeded.

An event failing at two destinations still counts as one event needing attention. Delivery and attempt counts remain separate in destination health, queue, inspector, incident, and replay views.

## Verification

```powershell
npm test
npm run build
npm run test:burst -- http://localhost:3001
```

The burst verifier creates a synthetic source, submits 100 independent HTTP requests to the real ingestion endpoint, measures dispatch and acknowledgement timing, verifies unique accepted IDs, checks persisted events, and verifies the expected destination IDs and delivery-record count. It reports timing and persistence results separately and does not claim success unless its checks pass.

No burst benchmark result is claimed here because a live authorized test run was not performed as part of this documentation update.

## Assumptions and interpretations

- Holdfast can recover events that it successfully received and persisted. It cannot reconstruct events that never reached the ingestion endpoint.
- Provider-side reconciliation, provider-specific signatures, and provider-specific SDK integrations are outside the current scope.
- A source routes each accepted event independently to its connected destinations.
- Previously successful deliveries are excluded from failure replay.
- Delivery ordering is not guaranteed across independent events or concurrent retries.
- Synthetic Playground payloads are for evaluation. Do not send real customer or payment data to a shared demonstration environment.

## Intentional scope decisions

| Feature | Why it is deferred |
|---|---|
| Incoming webhook deduplication | Provider retry identifiers and semantics differ; separate incoming requests are currently treated as separate events. |
| Strict event ordering | Reliable ordering requires a grouping key and policy for blocked events. |
| Provider-specific connectors and signature verification | Generic webhook ingestion and recovery are prioritized for this take-home. |
| Automatic payload field discovery | Business identifiers and field inference require additional configuration. |
| Full-text payload search | The current scope prioritizes storage, inspection, and recovery. |
| Automatic temporary outage simulation | Manual receiver modes reproduce healthy, unavailable, and slow behavior without extra simulation state. |
| Dedicated queue management | The read-only queue, delivery statuses, and attempt history cover the current recovery workflow. |
| WebSockets and streaming updates | The UI uses periodic polling where enabled to keep the client architecture simple. |
| Billing, teams, authentication, and roles | These are outside the take-home scope. |

## Known limitations

- A duplicate outgoing delivery is possible after an ambiguous HTTP result or worker interruption.
- Incoming webhook deduplication is not implemented.
- Strict event ordering is not guaranteed.
- The worker runs in the backend process and requires that process to remain active for scheduled work.
- A shared demonstration database is not a multi-tenant production environment.
- External destination egress validation is conservative but not a complete proxy-grade network security boundary.
- Long-running availability, capacity, retention, and browser/mobile usability have not been measured as production guarantees.

## Further documentation

- [PRODUCT.md](PRODUCT.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [TEST-EVIDENCE.md](TEST-EVIDENCE.md)
