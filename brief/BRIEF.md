# Holdfast • The Missing Events take-home

Riya is one of three engineers at a store. A 20-minute outage left a paying customer without an order. Stripe, Shopify and GitHub have different retry behavior. Two more providers and a second app are coming. Build and deploy a product she can trust the next morning.

The evaluator must be able to send 100 events in ten seconds, verify each acceptance, break a receiver, restore it, inspect and recover deliveries, and send one event to healthy and failing apps simultaneously. The browser demo must work on phone and laptop without a separate server or provider credentials. Include a slow receiver. Cover all requirements in SPEC.md.

Scoring: product thinking 25%, design and craft 25%, system design 20%, AI direction 20%, code quality 10%. Five days from receipt, about 10–12 hours total. Work alone with AI permitted. Free tiers preferred. No billing, teams, roles or marketing site. Use original design and synthetic data.

## Product judgment

Start from the question “Which deliveries still need me?” Temporarily unavailable destinations should recover without intervention. Show automatic recovery separately from unresolved failures. Support safe, targeted replay. The extra feature is one outage recovery report per affected destination. It ties the failure window to actual delivery IDs and distinguishes automatic from manual outcomes. A separate AI assistant or a rules builder adds decisions during an incident.

## Research leads from planning

- [Hookdeck Issues](https://hookdeck.com/docs/issues) already groups failures and offers bulk recovery. Our hypothesis is that a concise morning summary makes outstanding work easier to identify. Test whether someone can identify it within ten seconds.
- [Svix Ingest](https://www.svix.com/ingest/) illustrates using an independent ingestion URL. [Svix FIFO](https://docs.svix.com/advanced-destinations/fifo-endpoints) shows the throughput cost of ordering for sending endpoints.
- [GitHub failed deliveries](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/handling-failed-webhook-deliveries) and [Stripe webhooks](https://docs.stripe.com/webhooks) illustrate different provider recovery policies.

Use these as sources to check before describing product behavior. No hands-on competitor usability study was conducted. This digest is a working summary. Keep the original brief available for submission review.
