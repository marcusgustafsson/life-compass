# Private beta preparation

Local acceptance for phase 9. Use only fictional identities on loopback. Keep the two-person sandbox separate from development, demo data and live credentials. Preserve data on restart and do not silently recreate removed memberships. Restore a backup without sessions into an empty database before upgrading a populated local installation. Reject unexpected changes to pre-existing records and migration history. Verify a year of chores, completed status, event participants, all exercise formats, a withdrawn disclosure, private access, and handoffs across New Year. Never restore over the running database.

## Run locally

Use the repository Node and pnpm versions with frozen dependencies, Docker Desktop on the local engine and a local `postgres:17.7-alpine` image. The launcher never pulls images, reads a database URL or deploys to AWS.

1. Run `pnpm beta:local` from the repository root. Leave the process running and open [the beta](http://127.0.0.1:4179/beta) in a browser. Use the exact loopback address.
2. Select Alex in a normal window and Sam in a private one. Tabs in the same profile share a session. The first launch creates the two accounts and a shared group named **Hemma**. Subsequent launches keep the group, data and membership changes. This is a separate, initially empty household, independent of the populated demo.
3. Choose **Gemensam kalender** and **Ny återkommande syssla**. Set a responsible person, first date, interval and last date. Preview the dates before saving. Choose the end of the planning period explicitly. Series are finite, up to 366 days including both boundaries. They do not renew automatically. Check off one occurrence in **Våra uppgifter**. Refresh the second window to see the change. Use **Lämning och hämtning** for individual trips.
4. Start with **Mina livsövningar** and **Min relation** individually. Use **Spara och pausa**. Then switch to **Våra livsövningar** or **Vårt relationshjul** for the agreements the group should see. This does not copy individual answers. Every current member can see the group's drafts. The profiles are deliberately accessible without passwords. Use only invented content, even on personal screens.
5. Choose **Ansvarsområden** for the saved household agreement. The separate standalone link is a resettable example.
6. Stop with Ctrl+C. Start with the same command after changing releases. If a forced stop leaves a container running, verify the local process has exited and inspect `docker ps --filter name=kompass-beta-local` before stopping only this container. Do not remove the data volumes. A process killed abruptly may skip the last backup.

## Local checks

- `pnpm beta:check` creates a disposable cluster, runs the real migration chain through 0034, writes a populated household, rejects an altered candidate, then upgrades and restores twice. It leaves the running beta untouched.
- `pnpm beta:smoke` needs the running beta and Playwright Chromium. It checks all seven signed-in entry points and the separate prototype for both accounts, keyboard access, mobile overflow, automated accessibility rules, workspace selection and rejection of other local names. It creates sessions and no planning records.
- `pnpm beta:backup` creates an additional custom-format database dump while the beta is running. It excludes login sessions and checks archive readability. This is separate from the full restore on next startup.
- `pnpm test:infra` covers the comparison rule and separation of local accounts and cookies.

## Data and recovery

The persistent Docker volumes are `kompass-beta-pg17` for the database and `kompass-beta-backups` for dumps. Each finished dump has a unique name. The script takes one on initial setup, before subsequent upgrades, hourly during use and on orderly shutdown. It reports errors to the terminal. Check the latest files with `docker exec kompass-beta-local ls -lt /backups`. Incomplete files have a `.partial` suffix. There is no automatic expiration. Monitor disk space. These copies live on the same machine and cannot protect against its loss.

If startup fails, keep both volumes and stop work on that database. Record the current version and archive name. Rehearse on a copy. Use a fresh PostgreSQL 17 cluster with the same owner and the restricted roles in `packages/database/local-init.sql`. Restore a chosen archive to an empty database with `pg_restore --exit-on-error`. Never use a clean-and-replace restore on the running household. Compare the migration journal and the original records, identify any changes after the backup, and reapply deletions and revocations before granting access. Review pending invitations, roles and group membership. Verify an empty session table, issue a new session secret, test both accounts and retain the original installation until recovery is accepted. No automatic promotion of an older archive is provided.

This is a fictional local preview. See [the decision and hosted release gates](../../docs/adr/0045-local-household-beta.md). No live sign-in, email, public listener or hosted backups.
