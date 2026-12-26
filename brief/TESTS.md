# Acceptance checks

Record evidence per test, including failures. These are target behaviors, not results.

| Check | Setup and evidence |
| --- | --- |
| Burst | Generate 100 distinct synthetic requests in 10 seconds on the deployment. Record actual elapsed time and HTTP results. Aim for 100 accepted. Compare every returned ID with persisted rows by batch, including after refresh. With two routes expect 200 deliveries for 100 acceptances. Reject a test that hides rejected requests. |
| Atomicity | Force a delivery insert failure locally. Check rollback of event and jobs, no 2xx. |
| Fan-out | Fail A and keep B healthy. Verify B succeeds while A is still failing. Keep A slow in a second run. Measure whether B continues progressing. |
| Automatic recovery | Restore A before exhaustion. Close browser between attempts. Reopen and verify success without manual replay. Verify the normal retry horizon covers the original 20-minute outage with a controlled clock. |
| Manual recovery | Exhaust A, restore it, retry one and bulk retry the rest from each supported entry point. Double-submit a replay. B must have no extra attempts. Old A attempts remain visible. Replay must reuse the persisted destination configuration without asking for a URL. |
| Worker interruption | Stop after claiming and again after an HTTP send. Reclaim on expiry, preserve stable IDs, reject stale lease completions and document duplicate possibility. |
| Report | Reconcile counts against distinct affected deliveries. Test automatic recovery, mixed recovery, healthy destination with unresolved work, and all four incident states. Verify automatic RESOLVED only after every affected delivery succeeds; verify NEEDS_ATTENTION when healthy but unsuccessful work remains and no recovery is active. Show remaining work until zero. |
| Load | Verify workers use bounded claims, not an unbounded Promise.all. Check due-job index, replay limits and pool size. Explain the first likely 100× bottleneck using measured assumptions. |
| UI | Keyboard-only navigation, visible focus, Escape and focus return. Check 1440, 390 and 360 widths. Test empty, loading, offline/stale, long IDs, large nested JSON and hundreds of rows. |
| Isolation | Two private browser contexts. Verify receiver controls, payloads and replay actions cannot cross workspaces. Allow built-in receivers and operator-approved external destinations only in anonymous deployment. Reject arbitrary and unsafe outbound destinations. Verify configured destinations can be replayed without re-entering their URL. |
| Retry policy | With a controllable clock, verify accelerated 3/6/12-second scheduling and production-style scheduling through at least the 20-minute recovery horizon. Display the active accelerated schedule in the Playground. On the deployment, separately verify that the real worker retries after the browser is closed. |
| Replay race | Submit concurrent single and bulk replay requests for the same failed delivery. Verify one conditional transition wins, no duplicate replay cycle is created, successful deliveries are excluded, and stable event/delivery IDs remain unchanged. |
| Destination safety | Configure a built-in receiver, an approved external HTTPS destination, and rejected arbitrary/private/unsafe targets. Verify both built-in and external targets use the same HTTP delivery pipeline. |
| Database isolation | Run automated tests against a dedicated Supabase test project or test database connection. Verify migrations, fixtures, cleanup, and failure injection cannot change the deployed demonstration database. |
| Database connection | Verify the selected server-side connection string, SSL, pool size, and IPv4/IPv6 behavior. For a persistent worker, prove direct IPv6 or Supavisor session mode works for transactions, leases, and SKIP LOCKED. Do not use transaction mode without documenting prepared-statement and session limitations. |
| Migration repeatability | Apply committed Drizzle migrations to an empty test database, rerun the migration command, and verify it is idempotent or reports no pending work. |
| Deployment | Test links in a private window and check actual retries after idle time. Keep running for 14 days. |

Use deterministic worker tests with a fake clock and integration tests with a controlled HTTP receiver. Give priority to lost jobs, duplicate replay, unavailable destinations and crash recovery. Only run traffic against your own authorized targets.
