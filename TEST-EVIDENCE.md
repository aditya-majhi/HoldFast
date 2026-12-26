# Holdfast verification evidence

Evidence recorded during Phase 5. Tests that were not run are marked explicitly.

| Check | Result | Evidence / limitation |
|---|---|---|
| Build | PASS | `npm run build` completed successfully. |
| Deterministic retry tests | PASS | `npm test`: 1 file, 2 tests passed using the single-threaded Vitest pool available in this workspace. |
| Supabase migration | BLOCKED | The new active-incident partial unique index is generated but not applied: the demo database currently has two active Orders API incidents. No incident row was changed automatically. |
| Browser/API availability | PASS | Vite page and `/api/overview` returned HTTP 200. |
| Atomic acceptance smoke test | PASS | Playground accepted one event through the live gateway. |
| Fan-out isolation | PASS | Analytics delivered while Orders returned 503 and retried. |
| Automatic recovery | PASS | After Orders was restored, a new event delivered to both destinations without replay. |
| 100-event burst | PASS for measured run | 100 accepted, 0 rejected, 8.77 seconds. This is environment evidence, not a general capacity guarantee. |
| Original raw payload and attempts | PARTIAL | Implemented and exposed by the API/Inspector; not independently reconciled against every row in a clean test database. |
| Manual single/bulk replay | PARTIAL | Backend and UI paths implemented; live replay-race test remains. |
| Worker crash before/after HTTP | NOT RUN | Requires controlled process interruption and duplicate-outcome verification. |
| Lease expiry and stale completion | NOT RUN | Requires a deterministic integration harness. |
| Slow receiver isolation | NOT RUN in final run | Controlled slow mode exists; final measured evidence remains. |
| Responsive screenshots | NOT RUN | Playwright is not installed in the workspace. |
| Keyboard accessibility | NOT RUN | Requires browser automation or manual browser inspection. |
| Two-workspace isolation | NOT RUN | Full authentication/ownership system is deferred; public allowlist controls are implemented. |
| 14-day availability | NOT RUN | Cannot claim without a running deployment and time passage. |

The Supabase demonstration database contains invented smoke-test traffic from the measured runs. Automated tests should use a separate Supabase test project and must not mutate this database.
