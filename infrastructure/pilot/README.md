# Two-person pilot acceptance

- Compare the 512 MiB and 1 GiB configurations with 500 historical tasks per workspace. Keep at least 256 MiB outside the two containers for the OS and proxy and 20% spare in each measured memory limit. Local p95 targets are 200 ms per concurrent dashboard batch and 150 ms for an authenticated write including CSRF. Any unexpected HTTP response fails the exercise.
- Return only dashboard-visible tasks to the checklist, retain completed tasks for undo and history, preserve the complete task API, summary counts and workspace authorization. Keep private responses uncached.
- Estimate recurring monthly SEK including configurable exchange rate, assumed tax, backup storage and uploads, snapshot usage and other charges. Flag totals at or above 100 SEK before rounding.
- Run the built API and PostgreSQL under a combined 256 or 704 MiB limit per installation. Measure successful reads by two concurrent clients and fail on memory kills.
- Create two fictional personal tasks and a shared task through the API. Restore a logical dump to a separate, fresh cluster and repeat access checks with new sessions. Both users must see the shared task, and neither may read or change the other's private list.
- No host database, credentials, AWS resources, public ports, real accounts or persisted dumps. Owner privileges are limited to setup, recovery and synthetic history generation. No change to production authentication.

## Repeat locally

Use the repository's Node and pnpm versions, frozen dependencies and a local Linux Docker engine with cgroup v2 memory limits and peak accounting. Preload `postgres:17.7-alpine`, `node:26-alpine` and `caddy:2-alpine` on that engine. No images are pulled by the script. Run from the repository root.

- `pnpm pilot:budget` prints five monthly scenarios. Pass a new exchange rate with `pnpm pilot:budget 10.75`. See [assumptions and limitations](../../docs/deployment.md#two-person-stockholm-pilot).
- `pnpm pilot:check 1024` (default) or `pnpm pilot:check 512` rebuilds the frontend, API and local reminder CLI, then runs the full exercise. It needs no running compose stack or local secrets. Builds run on the host. The Node container shares only its database container's loopback interface and uses read-only code mounts. The source and recovery installations have separate networks and volumes.
- Setup applies restricted roles from the local fixture and runs the migration chain. Two sessions go through onboarding and group invitation acceptance. Each client cycles through overview, daily summary, personal tasks and shared tasks ten times. Timings include HTTP and JSON parsing on loopback. A local reminder scan runs once per API start.
- The script streams a custom-format dump from the source container to a newly initialized PostgreSQL cluster after recreating global roles. It rechecks migration history, logs in afresh, repeats all access checks and verifies that a new shared task is visible to the other user. The recovery step never seeds tasks.
- After recovery, the disposable cluster receives 500 synthetic tasks per workspace (350 archived, 50 paused, 75 completed, 25 inbox). Two clients on one IP alternate between personal and shared scopes for ten rounds each. A batch concurrently reads overview, checklist, mission, latest wheel, exercises and daily summary. Each batch is followed by a shared write with fresh CSRF. Measure the 19th of 20 sorted times per operation. This is a representative API workload, not every request a browser makes.
- A nonzero exit indicates failure. Check Docker support and image availability first. Automatic removal and the exit trap clean up the temporary containers on normal exit and handled failures. A forcibly terminated host process may require manual cleanup.

The two PostgreSQL containers coexist to transfer the dump. Limits are per installation, so allow more RAM on the test host. The Node peak includes the probe, migrations, worker and page cache. Separate process peaks need not coincide. The tiny dataset exercises data integrity and authorization, not long-term memory use, real backup sizes or internet latency.

## Local serving profile

| Total MiB | Node | PostgreSQL | shared_buffers | max_connections | Caddy | Remaining for host |
| --------: | ---: | ---------: | -------------: | --------------: | ----: | -----------------: |
|       512 |  152 |        104 |          16 MB |              20 |    64 |                192 |
|      1024 |  384 |        320 |          32 MB |              35 |    64 |                256 |

Both run with 1 MB PostgreSQL work_mem, four API pool connections, a 192 MiB V8 old-space ceiling and no container swap. The container memory limit applies to the entire Node process group, including the test client. The V8 ceiling is not a reservation. The load phase adds Caddy on the same isolated loopback network. CPU quotas of one core per API and DB container and 0.25 for Caddy model a short burst only. Docker does not enforce the total RAM of the host or simulate CPU credit exhaustion.

`pnpm pilot:site` produces `infrastructure/pilot/dist/site` from the web build with precompressed Brotli and gzip JS/CSS. Only publish this site directory. The [Caddyfile](Caddyfile) expects that release at `/srv/kompass`, a same-host API on loopback port 3001 and content-hashed public files in `/assets/`. Never store uploads there. The probe checks deep links, byte equivalence and caching for both encodings, error routes and no-store API responses. See [Caddy precompressed files](https://caddyserver.com/docs/caddyfile/directives/file_server).

The default address and bind are local-only HTTP. A future approved installation needs a real hostname in `KOMPASS_SITE`, a reviewed listener in `KOMPASS_BIND`, persistent certificate storage, matching HTTPS PUBLIC_ORIGIN, a production runtime with Cognito, tested access restrictions and firewall rules. Never expose the development harness. Recheck all limits including memory during a live backup, recovery time, cold starts, CPU burst capacity, sustained activity and real network latency before adding household data.
