# Holdfast

Holdfast stores incoming webhooks and delivers them to each connected application independently. If Orders accepts a payment event while Analytics is offline, Holdfast retries Analytics. Riya can inspect every attempt and replay just the deliveries that still need help.

**[Try the demo without setup](#try-the-demo-without-setup)** · [Connect a sender](#connect-a-sender) · [Screen guide](#screen-guide) · [Run locally](#local-development)

## Connect a sender

Suppose a test store sends an order update to two applications. The **sender** posts the update to a Holdfast **source**. Each **destination** is a receiving application. A **route** connects a source to a destination.

| URL                  | Where it goes                            | Example                                      |
| -------------------- | ---------------------------------------- | -------------------------------------------- |
| Incoming webhook URL | Paste into the sender’s webhook settings | `https://<holdfast-api-host>/ingest/<token>` |
| Destination URL      | Enter in Holdfast under **Connections**  | `https://orders.example.com/webhooks/orders` |

Use synthetic data and endpoints you control. The shared demo displays event payloads and destination details. Keep real customer data and credentials out of it.

### 1. Create the incoming webhook URL

1. Open **Connections → Create a source URL**.
2. Enter a **Source name** such as `Test store`.
3. Under **Connect destinations (optional)**, select existing destinations if you want to reuse them. For a quick test, select **Orders API** and **Analytics API**. You can also start with no destinations and add your own in step 3.
4. Click **Add source**, then **Copy webhook URL**. Save it privately before leaving the screen. Holdfast shows the full URL only once and stores a hash of its token.

### 2. Give the URL to the sender

Open the test sender’s webhook settings, create an HTTP POST subscription and paste the copied URL into its endpoint or callback field. Choose the event types you want it to send, such as order creation. Use the complete URL, including `/ingest/<token>`.

**Connect at least one destination before sending a test or enabling the subscription.** If the sender immediately tests a URL when you save it, complete step 3 first. An unconnected source returns HTTP `409` and the event is not stored.

The sender must support a generic HTTP POST. Holdfast does not configure subscriptions on a provider’s behalf or implement provider-specific verification challenges.

### 3. Choose where events go

Open **Connections → Choose where events go** and explicitly select **Test store** in the **Source** dropdown. Check the selected source even if you just created it.

| To do this                          | Action                                                                                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reuse an existing destination       | Find it in the list and click **Connect**. If it already says **Connected to selected source**, no change is needed.                                                                                      |
| Add your own application            | Enter a **Name**, select **External HTTPS endpoint**, enter the public **HTTPS endpoint URL**, then click **Save and connect**. Replace the example URL above with a reachable test endpoint you control. |
| Create a managed test receiver      | Enter a **Name**, select **Built-in receiver**, leave **Endpoint URL (optional)** blank and click **Save and connect**.                                                                                   |
| Send the same event to a second app | Keep the same source selected and connect another destination. Check the source card for both names.                                                                                                      |
| Stop future sends to an app         | Select the source and click **Disconnect** beside that destination. Existing deliveries and their history remain unchanged.                                                                               |

The hosted backend must be able to reach external destinations. A URL on your laptop’s `localhost` won't work. Changing routes affects future events only. Adding Analytics tomorrow won't create Analytics deliveries for yesterday’s events.

### 4. Send one event and verify both deliveries

Enable the subscription and use the sender’s test action. Alternatively, run **one** of the commands below with your copied source URL. Each request creates a separate event.

**PowerShell**

```powershell
$incoming = Read-Host "Paste the Holdfast incoming webhook URL"
$body = @{ type = "order.created"; data = @{ orderId = "demo-1042" } } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri $incoming -ContentType "application/json" -Body $body
```

**Bash**

```bash
read -r -s -p "Paste the Holdfast incoming webhook URL: " incoming
printf '\n'
curl -i -X POST "$incoming" -H 'Content-Type: application/json' \
  -d '{"type":"order.created","data":{"orderId":"demo-1042"}}'
```

With two routes, expect HTTP `202 Accepted` and a response containing an `eventId` and `deliveries` equal to `2`. This confirms storage. To verify receipt, open **Events → All events**, select the new event and compare its ID and payload with the test. Expand the attempts under each destination to see the actual HTTP result. When both receivers return a successful 2xx response, the event becomes **Fully delivered**.

| Ingestion response | What to check                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `401`              | The token is unknown or the source is disabled. Check the full incoming URL.                 |
| `409`              | The source has no routes. Connect a destination, then resend from the sender.                |
| `413`              | The request exceeds the 256 KB ingestion limit. Use a smaller payload.                       |
| `503`              | Holdfast could not confirm storage. Check backend and database availability before retrying. |

## Try the demo without setup

Open the deployed app and go straight to **Playground**. The demo includes a sender and two controllable receivers. You don't need a provider account, webhook URL, local server or database.

Select **Store events**. Check that **Destinations receiving this event** lists **Orders API** and **Analytics API**. Use **Reset receiver modes** if a previous test left either receiver failing. This resets built-in modes across the demo. It leaves routes, history and stopped deliveries in place.

### A. Watch one event reach two apps

1. Choose **Stripe · payment_intent.succeeded** under **Payload preset**. Set **Events to send** to **1 event**, then click **Send events**.
2. Expect **1 event accepted · 2 deliveries created**. Open **Overview → Recent activity** and select the new event.
3. Check the payload and expand both destination attempts. With both built-in receivers healthy, expect two HTTP 200 responses and one fully delivered event.

### B. Recover automatically from a short outage

1. In **Playground**, leave Orders **Healthy** and set Analytics to **503 Unavailable**. Send **1 event**.
2. After the first failure, switch Analytics back to **Healthy** while retries remain. For a quick test, switch it back around five seconds after sending.
3. Open the event again after the next retry. Orders should have one successful attempt. Analytics should show a 503 followed by a later 200. No replay click is needed.

The demo waits 3, 6 and 12 seconds between retryable failures. For an immediate 503, the last automatic attempt is roughly 21 seconds after the first, plus worker and queue delays.

### C. Recover one event or a batch after retries stop

1. Set Analytics to **503 Unavailable** again. Leave Orders **Healthy**, choose **10 events** and click **Send events**.
2. Keep Analytics unavailable until the events appear in **Needs attention**. Open **Overview → Recent incidents** and choose the Analytics incident to see unresolved deliveries.
3. Restore Analytics to **Healthy**. Once automatic retries have stopped, restoring the receiver alone does not requeue those deliveries.
4. Open **Events → Needs attention**. Click **Replay failed** on one event. Select the remaining test events and click **Replay selected**. Check the confirmation before proceeding.
5. Reopen an event after processing. Analytics should have a new attempt cycle, and Orders should still have its original success. Reopen the incident to check the **Manual** and **Unresolved** counts.

**Replay all failed** covers eligible failures across the entire demo, including other pages and sources. Use **Replay selected** to limit the action to your test events. A queued replay still needs a successful receiver response.

### D. Test a slow receiver

Set Analytics to **Slow receiver** and send one event. The built-in delay is 6.5 seconds and the default worker timeout is 5 seconds. Check that Orders can finish independently. A timeout leaves the receiving app’s outcome uncertain. Restore Analytics to **Healthy**, check the next attempt and use **Reset receiver modes** before leaving.

## Screen guide

| Screen or panel     | What to look for                                                                                        | What you can do                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview**        | The current issue, event totals, destination backlog, last HTTP result, recent activity and incidents   | Open a count to see matching events, inspect recent activity or choose **View incident**.                                                               |
| **Events**          | One row per original event with a result for each destination                                           | Filter by status, change page size, inspect an event or replay failed deliveries. Bulk controls appear under **Needs attention**.                       |
| **Connections**     | Incoming sources, outgoing destinations and the routes between them                                     | Generate a URL, select a source, add or reuse a receiver, connect or disconnect routes.                                                                 |
| **Playground**      | The selected source’s real routes, built-in receiver modes and active retry schedule                    | Send 1, 10 or 100 synthetic Stripe, Shopify, GitHub or custom JSON events. Connected external endpoints also receive these requests.                    |
| **Event Inspector** | Original payload, stored headers, event ID and separate attempt histories                               | Open an event from Overview or Events. Copy the ID or payload, expand an attempt for its timestamp and response excerpt, or replay failed destinations. |
| **Incident Report** | A single destination’s affected deliveries, automatic recoveries, manual recoveries and unresolved work | Open a recent incident to see what recovered. **Replay unresolved deliveries** queues eligible failures whose retries have stopped.                     |

If a list or report still shows an earlier result, reopen it to fetch the latest state. The incident report groups observed delivery failures. A failed request alone cannot establish that the whole destination was offline.

## What happens after a webhook arrives?

```mermaid
flowchart TD
    S[Sender] -->|POST| G[Validate source]
    G --> T[Store event and delivery rows]
    P[Playground] --> T
    T -->|Commit| DB[(PostgreSQL)]
    DB -->|After commit| ACK[Respond to sender or Playground]
    DB --> W[Worker claims due deliveries]
    W --> O[Orders API]
    W --> A[Analytics API]
    O --> H[Record each attempt]
    A --> H
    H -->|2xx| D[Delivered]
    H -->|Retryable and attempts remain| R[Schedule retry]
    R --> W
    H -->|Retries stopped| N[Needs attention]
    N -->|Manual replay| W
```

An **event** is the original webhook. A **delivery** tracks one event going to one destination. An **attempt** is one HTTP request for that delivery. Ten events routed to two apps create 20 deliveries. Retrying Analytics adds attempts to its existing deliveries.

Holdfast commits the event and its routes’ delivery records together before acknowledging an incoming POST. The worker runs independently of the browser. Holdfast can recover accepted events even when a destination is down. It cannot reconstruct events that never reached it.

**Overview counts original events once.** If 60 events fail at both destinations and three fail at one, **Needs attention** shows 63 events. The destination rows account for 123 failed deliveries.

| Event status        | Rule                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Needs attention** | At least one destination has stopped retrying after a failure. This takes priority over other pending deliveries. |
| **In progress**     | At least one delivery is waiting, sending or retrying, and none has stopped after a failure.                      |
| **Fully delivered** | Every destination has accepted its delivery.                                                                      |

### Delivery guarantees and retry policy

Holdfast uses at-least-once delivery with bounded retries. If a receiver processes a request and its response gets lost, a retry can reach the same receiver again. Use the stable `x-holdfast-delivery-id` to recognize repeat attempts and store it alongside the business change. The `x-holdfast-event-id` identifies the original event across destinations.

HTTP 429, server errors, network failures and timeouts can be retried. A permanent rejection such as HTTP 400 needs attention immediately. Inspect the response and fix the receiver before replaying. Replay reuses the stored payload and delivery ID and preserves earlier attempts.

The short demo schedule makes recovery observable in one sitting. With `RETRY_PROFILE=production`, the delays are 30, 120, 300, 900, 1800 and 3600 seconds. The demo schedule alone will not span a 20-minute outage.

## Local development

Only developers running Holdfast locally need this section. The frontend uses React and Vite. Express handles ingestion, the API, built-in receivers and the worker. PostgreSQL stores the delivery queue and history. Drizzle manages schema migrations.

Use Node.js 22.14 or a compatible release, npm and a dedicated PostgreSQL database. From the repository root in PowerShell, install the dependencies and create a local environment file.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set `DATABASE_URL` in `.env` and check that it points to the intended development database before migrating. Set a private `DEMO_SOURCE_TOKEN` before the first startup.

```powershell
npm run db:migrate
npm run dev
```

Open [the local dashboard](http://localhost:5173). The backend uses port 3001 by default. To run the two processes separately, use `npm run dev:server` and `npm run dev:client` in different terminals.

## Environment variables

| Variable                         | Purpose                                                      | Required | Default                                  |
| -------------------------------- | ------------------------------------------------------------ | -------: | ---------------------------------------- |
| `DATABASE_URL`                   | Server-side PostgreSQL connection string                     |      Yes | Local PostgreSQL fallback exists in code |
| `DB_SSL`                         | Enables PostgreSQL SSL when set to `require`                 |       No | Disabled                                 |
| `DB_POOL_SIZE`                   | PostgreSQL pool maximum                                      |       No | `15`                                     |
| `PORT`                           | Express API and receiver port                                |       No | `3001`                                   |
| `RECEIVER_BASE_URL`              | Base URL for built-in controlled receivers                   |       No | `http://localhost:<PORT>`                |
| `INGEST_BASE_URL`                | Fallback base for generated public URL configuration         |       No | `http://localhost:<PORT>`                |
| `PUBLIC_BASE_URL`                | Base URL used in generated incoming webhook URLs             |       No | `INGEST_BASE_URL`                        |
| `DEMO_SOURCE_TOKEN`              | Token used to initialize the default demo source             |       No | Development placeholder                  |
| `RETRY_PROFILE`                  | Retry profile selector                                       |       No | `demo`                                   |
| `RETRY_SCHEDULE_SECONDS`         | Comma-separated retry delays overriding the profile          |       No | Empty                                    |
| `WORKER_GLOBAL_CONCURRENCY`      | Maximum in-flight deliveries per worker process              |       No | `10`                                     |
| `WORKER_DESTINATION_CONCURRENCY` | Maximum active deliveries per destination per worker process |       No | `3`                                      |
| `WORKER_REQUEST_TIMEOUT_MS`      | Outbound request timeout                                     |       No | `5000`                                   |
| `WORKER_LEASE_SECONDS`           | Delivery lease duration                                      |       No | `12`                                     |
| `WORKER_POLL_INTERVAL_MS`        | Worker polling interval                                      |       No | `1000`                                   |
| `INGEST_DIAGNOSTICS`             | Enables safe ingestion timing and pool diagnostics           |       No | `false`                                  |

## Split deployment

| Service  | Configuration                                                                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vercel   | Build the frontend from the repository root with `npm run build` and publish `dist`.                                                                           |
| Render   | Run a Node web service from the same root. Install with `npm ci --include=dev` and start with `npm run start`. Keep the worker running in the backend process. |
| Supabase | Apply the committed migrations to a separate demo database before starting the worker. Keep database credentials on the backend.                               |

Set `PUBLIC_BASE_URL` to the public HTTPS **backend** origin without a trailing slash. Use that origin for sender webhooks. Keep the built-in receivers on the backend’s internal port. When reusing a database, verify the stored receiver URLs still match that port.

For a frontend using relative `/api` requests, configure a Vercel rewrite from `/api/:path*` to `https://<render-host>/api/:path*`, preserving the API prefix. If the frontend already calls Render directly through `VITE_API_URL`, use the Render origin there and allow the deployed frontend origin on the backend. Use one routing method. Check that **Overview** receives JSON from the backend.

Closing the dashboard does not stop the worker. If the backend host sleeps, scheduled retries wait until it resumes. Choose an always-running instance when uninterrupted recovery is required.

## Verification

```powershell
npm test
npm run build
node scripts/verify-burst.mjs http://localhost:3001
```

Run the burst check against a running test backend with two built-in receivers. For a deployed test, replace the local address with the Render origin. The script creates synthetic data. Use a dedicated test environment and keep both receivers healthy for the baseline.

**Playground sends one batch request.** The burst check exercises the public ingestion path with 100 independent POST requests. Verify that each accepted ID is unique and stored, with one delivery for each expected destination. With 100 accepted events and two routes, expect 200 delivery records. Record the time to start all requests separately from the time to receive all responses and verify persistence. A persistence count alone cannot establish the ten-second dispatch target.

## Intentional scope decisions

| Feature                                                 | Why it is deferred                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Incoming webhook deduplication                          | Provider retry identifiers and semantics differ; separate incoming requests are currently treated as separate events. |
| Strict event ordering                                   | Reliable ordering requires a grouping key and policy for blocked events.                                              |
| Provider-specific connectors and signature verification | Generic webhook ingestion and recovery are prioritized for this take-home.                                            |
| Automatic payload field discovery                       | Business identifiers and field inference require additional configuration.                                            |
| Full-text payload search                                | The current scope prioritizes storage, inspection, and recovery.                                                      |
| Automatic temporary outage simulation                   | Manual receiver modes reproduce healthy, unavailable, and slow behavior without extra simulation state.               |
| Dedicated queue management                              | The read-only queue, delivery statuses, and attempt history cover the current recovery workflow.                      |
| WebSockets and streaming updates                        | The UI uses periodic polling where enabled to keep the client architecture simple.                                    |
| Billing, teams, authentication, and roles               | These are outside the take-home scope.                                                                                |

## Known limitations

- Holdfast reports failures in the dashboard. Email and Slack alerts are deferred.
- The shared demo has no per-user isolation. Receiver changes and replays can affect other testers. Use invented data only.
- The same incoming payload submitted twice can create two events. Concurrent retries can change arrival order.
- Public HTTPS destination checks have limits. Provider signatures and destination ownership are not verified. Use controlled test endpoints.
- A replay preview can change before confirmation because eligibility is checked again when the request runs.

## Further reading

[Product decisions](PRODUCT.md) · [Architecture and failure handling](ARCHITECTURE.md)
