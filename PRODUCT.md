# Holdfast product note

## The job

Riya is one of three engineers at a store. A short provider outage left a paying customer without an order, and more providers and a second app are coming. Holdfast gives her an independent ingestion URL, stores the original event before acknowledging it, and delivers it to each destination independently. The first question is not “what is the system doing?” but “which deliveries still need me?”

## Product decisions

The active outage view leads with the affected destination, stored count, recovery status, and next action. Temporary failures recover automatically; exhausted work stays visible for targeted replay. Replay reuses the saved destination configuration, preserves event and delivery IDs, and never resends a successful destination in a bulk action.

The Outage Recovery Report is the one extra feature. It labels the evidence honestly as “Observed delivery failures,” links the affected delivery IDs, and splits automatic recovery, manual recovery, and unresolved work. A retry is not another customer and a single response does not prove a host outage.

## Design evolution

The first concept used a quiet incident desk: an amber edge for automatic recovery, red only for intervention, aligned destination rows, and no decorative KPI tiles. The implementation keeps that direction and adds an Event Inspector drawer plus an Incident Details drawer. The drawers make attempts, raw payloads, recovery counts, and replay actions available without losing the operational overview.

## Trade-offs

Holdfast uses at-least-once delivery. A timeout or worker crash after the receiver processed an event can produce a duplicate, so stable IDs and receiver-side idempotency are explicit. Strict keyed FIFO, provider reconciliation, signature verification, payload transforms, and conditional routing are deferred to protect the durable ingestion and recovery slice.

The public demo allows built-in receivers by default. External destinations require a server-side feature flag and hostname allowlist; a client checkbox cannot approve an outbound target. Full authentication and destination ownership verification are intentionally outside this take-home.

## Next experiment

The next product experiment is whether a developer can identify unresolved work and recover one destination without opening the event inspector. Measure time-to-correct-action across the Overview and Incident Details flow, including mobile width, while checking that users do not replay already delivered destinations.
