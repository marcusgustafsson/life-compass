# ADR 0045 · Local household beta and migration rehearsal

2026-12-26. Accepted for fictional local tests only. Extends [the migration compatibility decision](0032-converging-migration-histories.md), [relationship reflections](0039-relationship-reflections.md) and [household schedules](0044-household-handoffs.md).

## Scope

Two household members should be able to explore calendars, assigned tasks and life exercises across releases. The user chose local preparation first and deferred the public address. Keep the beta, developer database, disposable tests and demo separate. Run the existing application on loopback with two fictional profiles, an isolated cookie and a persistent PostgreSQL volume. The opening screen is part of the local preview only. A shared computer user can enter either profile. Real data must wait.

## Updating

On a populated restart the offline launcher records a digest per application table over the original columns and sorted rows, excluding transient authentication sessions. It dumps the database, restores into a new scratch database, checks the previous contents, runs the normal versioned migrations, compares again and initializes the restricted API against that copy. Any discrepancy stops the update. Only after success does it migrate the original and verify the same records again. The restore runs on the same database server and shares global roles. It is not disaster recovery from loss of the machine.

Use additive migrations. Keep old fields and exercise renderers while a new version is being adopted. Do not edit committed migrations, recreate user identities by email, silently reset a workspace or reconstruct old answers from the latest form. An intentional backfill, renamed field or data conversion needs explicit mapping and separate reviewed evidence. This conservative comparison will block those conversions. The fingerprints cover stored values, not the meaning of arbitrary future code or access policies. When an application rollback is compatible, keep the newer database. Restoring an old dump risks undoing contributions and access withdrawals made after it.

## Hosted release gates

Before real use, require separate verified accounts with restricted registration and a protected HTTPS origin, independent development and live databases, stable identity mapping, reviewed secrets and permissions, encrypted backups outside the host, a retention policy, restore testing on a new host, agreed recovery time and tolerated data loss, and alerting. Before any restore goes live, reconcile post-backup changes including deletions, membership removals, invitations and sharing revocations. Prepare rollback and recheck all privacy boundaries. Review costs and authorize the target environment separately. Never expose the local preview to the internet or a shared network.

[Local commands, walkthrough and recovery notes](../../infrastructure/beta/README.md)
