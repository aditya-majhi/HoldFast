# Start here • Holdfast

Extract into a fresh project folder. Open that folder in VS Code, initialize Git and use a new local Codex chat from that root. Preserve this planning chat separately from Codex logs. After your first exchange confirm that the newest session metadata references this folder. Keep originals private. Do not copy unrelated sessions into the project.

These are working materials. They do not replace your final README.md, PRODUCT.md, ARCHITECTURE.md or your own ai/PROMPTS.md. The brief is a digest of the assignment. If you save the original text locally, avoid publishing private recruiting material without permission.

## 0 • Paste first

We are building Holdfast for the assignment “The Missing Events”. Read AGENTS.md and all five files in brief/. Inspect the current folder. Do not edit yet. Give me a short plan that fits the remaining portion of the 10–12 hour budget. Identify the biggest delivery reliability risk and the biggest usability risk. Check official hosting limits for background work, sleep, retry timing, quotas and 14-day availability before recommending one deployable stack. Link evidence and label anything unverified. Explain how you will test a 100-event burst and recovery with the browser closed. Propose an active-outage overview and the first vertical slice. Respect the deferred ordering decision. Stop after the plan.

## 1 • Design checkpoint

Use $frontend-design if installed, otherwise follow brief/DESIGN.md. Create a quick local HTML/CSS design study under a separate prototype folder using invented fixtures. Show the six views linked together with the outage overview first, and render the overview on desktop and phone. Focus on the failure, affected count, recovery status and next action. No production code yet. Reuse styles, avoid a full second application, and cap this exercise at about 30 minutes. Use Playwright if available to inspect the rendered output and save screenshots outside the public build. Describe three specific issues with the first pass. Preserve the first pass for comparison.

## 2 • Prove delivery on the actual runtime

Implement the smallest end-to-end slice using the chosen stack. Use Supabase as managed PostgreSQL, Drizzle ORM with committed reproducible migrations, one demo source, two independent controlled HTTP receivers and a durable worker. Persist one event and both jobs atomically. Run through A failing and B healthy, then restore A. Add tests for rollback, independent results, timeout, lease expiry and stale completion. Use a server-side Supabase PostgreSQL connection string and verify the deployment's direct versus Supavisor session-mode choice. Provide deploy configuration and verify background execution on the selected host once access is available. Show exact results and remaining blockers.

Destination setup must support creating a source and destination before any sample webhook arrives. Persist the configured destination so retries and replay never ask for its URL again. Keep the real HTTP delivery path shared by built-in and approved external destinations. In the public anonymous deployment, permit built-in receivers and explicitly operator-approved external HTTPS destinations only; do not expose arbitrary outbound URLs.

## 3 • Recovery and protection

Implement due-time retries, bounded fair scheduling, attempt history, separate destination health/delivery state/incident state, and idempotent replay eligibility. Use incident states OPEN, RECOVERING, NEEDS_ATTENTION, and RESOLVED; automatically resolve only after every affected delivery succeeds. Test one and bulk replay from every supported UI entry point, concurrent clicks, stable IDs, persisted destination reuse, and no replay of healthy destinations. Add isolated demo controls, request budgets and safe approved destinations before public use. Implement the small outage report using distinct affected deliveries. Leave optional circuit breaking until core paths pass.

## 4 • Connect the interface

Implement the reviewed design against live APIs. Prioritize Playground, Events and inspector, then Overview and the recovery report, then Connections and its three dialogs. Work one view at a time. Show how to verify each milestone. Remove fixtures from the runtime. Verify the six flows against brief/FLOWS.md. Test desktop and mobile. Preserve the revised screenshots and list what changed.

The Playground must show the active accelerated retry schedule (3, 6, 12 seconds). Use synthetic Stripe, Shopify, GitHub and custom JSON presets, while documenting that provider-specific verification, reconciliation, field extraction, conditional routing and strict keyed FIFO are deferred.

## 5 • Verify and prepare handoff

Run brief/TESTS.md where authorized. Return an evidence table including untested cases. Fix high-impact issues first. Draft factual README setup, environment names, assumptions and known limits including best-effort ordering. Provide a diagram and evidence notes for my architecture and product write-ups. Flag any guessed values. Leave personal decisions, AI reflections and publication to me.

The README must document durable acceptance, at-least-once delivery, bounded automatic retries, manual recovery, stable IDs, possible duplicates after ambiguous outcomes, receiver-side idempotency, the accelerated demo schedule, the longer production-style schedule, configured external-destination limitations, public outbound restrictions, and all deferred provider features.

## Submission

- Use genuine commits. Share the live URL and repo, tested in a private window. Include demo access if required and keep the deployment available for 14 days.
- Write PRODUCT.md in your own words, about one page. Include Riya's main task, research, trade-offs, extra feature, first versus revised UI, next experiment and measure.
- Write ARCHITECTURE.md in your own words, about one page. Include path diagram, model, mid-delivery crash, duplicate handling, slow-app isolation and 100× traffic.
- Copy all project-specific raw sessions, including browser planning chats, to ai/sessions after removing secrets and personal data from copies. Keep failed prompts and dead ends. Inspect staged changes before committing.
- Read the Paxel privacy policy before opting in. If using it, follow the original assignment from the project folder with Docker running. Confirm only the intended repository and Windows Codex sessions are detected. Allow 15–30 minutes. Save the full project report at ai/paxel-report.pdf with all five dimensions, archetype, decision patterns, growth edge and habit stats. If opting out or unsupported, explain in ai/PROMPTS.md. Raw sessions remain required.
- Record a demo under five minutes showing send, failure, recovery and one decision you are proud of. Report actual approximate hours.
