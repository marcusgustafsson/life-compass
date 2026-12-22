# ADR 0033 — Two-person pilot sizing and request limits

2026-12-22. Local implementation verified. Hosted trial proposed.

## Decision

Use the [1 GB profile](../../infrastructure/pilot/README.md) as the target for the first approved Stockholm trial. The local drill reserves 256 MiB for the host after limiting Node, PostgreSQL and Caddy to 384, 320 and 64 MiB respectively. Keep the four-connection API pool. Build the public site off-host, serve precompressed hashed assets and revalidate the HTML entry point. Keep private responses out of shared caches. Retain the frontend CDK definitions for the managed alternative. See [budget and cloud gates](../deployment.md#two-person-stockholm-pilot).

On the overview, request the checklist projection of the workspace task list. PostgreSQL excludes archived and paused tasks and aggregates summary counts without loading descriptions or checklists into the API process. Completed records are needed for history and undo. The existing full list, workspace lock, RLS, version checks and authorization remain in force.

A burst of dashboard reads from two sessions exhausted the shared IP quota and returned 429 to the other user. Authenticated GET and HEAD requests to overview and workspace routes now share 120 requests per minute per server-verified actor across sessions. A second account has its own read quota even on the same connection. Anonymous requests, other routes and writes retain the plugin's normalized IP key and existing limits, including stricter invitation and login limits. This separates authenticated read traffic from the IP counter. Aggregate throughput can therefore grow with the number of active accounts. Revisit admission controls and multi-instance limiting before broadening access.

## Alternatives and limits

Both sizes met short local response-time targets. The 512 MB trial fell below 20% spare memory in the Node and database containers even after tuning the database. The safety margin is a planning choice. Measurements include local test-client overhead and reclaimable page cache. The test does not demonstrate a hard minimum for PostgreSQL or guarantee hosted performance. A 2 GB instance adds fixed cost without a demonstrated need. A single host still requires independent backups and has downtime during failure. No paid resources or production release are authorized by this decision.
