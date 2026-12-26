# Four navigation items, six views, three dialogs

| View | Location | Primary action |
| --- | --- | --- |
| Overview | / | Find an outage and identify intervention |
| Events | /events | Filter and replay failed deliveries |
| Event inspector | /events?event=ID | Inspect attempts per destination and replay one |
| Connections | /connections | Configure sources, destinations and their routes |
| Playground | /playground | Generate real requests and change receiver behavior |
| Incident report | /incidents/ID | Confirm resolution or recover remaining failures |

Connections has Sources, Destinations and Routes tabs. Three dialogs create a source, create a destination and connect a source to destinations. A destination URL is entered once during setup and persisted for later retries and replay; replay never asks for the URL again. The underlying implementation supports configurable external destinations, but the anonymous public deployment permits built-in receivers and explicitly operator-approved external destinations only. No provider credentials are required for testing. The inspector is a desktop drawer and full-screen phone view. Escape, Back and close restore the prior filter, scroll position and keyboard focus.

## Browser demo

1. Start with a preconfigured demonstration workspace. Offer “Try a failure” immediately. Keep this separate from live configuration.
2. Use synthetic Stripe, Shopify, GitHub or custom JSON. Choose 1, 10 or 100. Allow independent receiver modes and show their current values. Display the active accelerated retry schedule (3, 6, 12 seconds) and explain that production uses the same engine with a longer configured schedule.
3. Send the selected count as actual POSTs to the source URL. Use unique sample IDs and a batch identifier. Display accepted, rejected and unknown totals from real responses. Link to filtered Events.
4. Order API fails, Analytics succeeds. A single event shows 1/2 delivered and the state of the second delivery. Switch Orders to healthy during retries to observe automatic recovery.
5. Leave Orders failing through the demo retry window for manual recovery. Restore it, preview replay of unresolved failed deliveries only, confirm, then show progress. The same backend replay mechanism is available from Overview, Events, the Event Inspector, and Incident Details. One button must never resend successful Analytics deliveries. Concurrent replay clicks must result in one accepted replay request.
6. From an event, open both destinations. Show attempt-by-attempt timing and responses, raw payload, safe headers, copy actions and explicit truncation. Handle malformed or missing event types gracefully.

## Outage report • One extra feature

Open an incident on observed destination unavailability (for example a 503 or timeout). Label it “Observed delivery failures” so a single response never implies known host downtime. Attach each affected delivery once. Maintain incident status separately from destination health and individual delivery status. Use OPEN, RECOVERING, NEEDS_ATTENTION, and RESOLVED. A later successful attempt suggests recovery. Automatically resolve the incident only when every affected delivery has succeeded. If the destination is healthy but unsuccessful deliveries remain and no recovery work is active, use NEEDS_ATTENTION. Include a successful retry of a failed delivery even if no other event arrives. Keep permanent payload errors separately actionable. Acknowledgement-based resolution and resolution with exceptions are deferred.

Count distinct affected deliveries. Split into automatically recovered, manually recovered and still unresolved. Those counts must sum to affected. Label a success after a user-initiated replay cycle as manual. Never count retries as additional customers. Show first failure, first evidence of recovery, backlog cleared time and linked affected deliveries. Present unresolved work first. No estimated completion times without measured evidence. Preserve the original event and attempt history, stable event and delivery IDs, and possible duplicate warnings after ambiguous outcomes.
