# Two-person pilot acceptance

- Estimate recurring monthly SEK including configurable exchange rate, assumed tax, backup storage and uploads, snapshot usage and other charges. Flag totals at or above 100 SEK before rounding.
- Run the built API and PostgreSQL under a combined 704 MiB limit per installation. Measure successful reads by two concurrent clients and fail on memory kills.
- Create two fictional personal tasks and a shared task through the API. Restore a logical dump to a separate, fresh cluster and repeat access checks with new sessions. Both users must see the shared task, and neither may read or change the other's private list.
- No host database, credentials, AWS resources, public ports, real accounts or persisted dumps. Owner privileges are limited to setup and recovery. No change to production authentication.

## Repeat locally

Use the repository's Node and pnpm versions, frozen dependencies and a local Linux Docker engine with cgroup v2 memory limits and peak accounting. Preload `postgres:17.7-alpine` and `node:26-alpine` on that engine. No images are pulled by the script. Run from the repository root.

- `pnpm pilot:budget` prints four monthly scenarios. Pass a new exchange rate with `pnpm pilot:budget 10.75`. See [assumptions and limitations](../../docs/deployment.md#two-person-stockholm-pilot).
- `pnpm pilot:check` rebuilds the API and local reminder CLI, then runs the full exercise. It needs no running compose stack or local secrets. Builds run on the host. The Node container shares only its database container's loopback interface and uses read-only code mounts. The source and recovery installations have separate networks and volumes.
- Setup applies restricted roles from the local fixture and runs the migration chain. Two sessions go through onboarding and group invitation acceptance. Each client cycles through overview, daily summary, personal tasks and shared tasks ten times. Timings include HTTP and JSON parsing on loopback. A local reminder scan runs once per installation.
- The script streams a custom-format dump from the source container to a newly initialized PostgreSQL cluster after recreating global roles. It rechecks migration history, logs in afresh, repeats all access checks and verifies that a new shared task is visible to the other user. The recovery step never seeds tasks.
- A nonzero exit indicates failure. Check Docker support and image availability first. Automatic removal and the exit trap clean up the temporary containers on normal exit and handled failures. A forcibly terminated host process may require manual cleanup.

The two PostgreSQL containers coexist to transfer the dump. Limits are per installation, so allow more RAM on the test host. The Node peak includes the probe, migrations, worker and page cache. Separate process peaks need not coincide. The tiny dataset exercises data integrity and authorization, not long-term memory use, real backup sizes or internet latency.
