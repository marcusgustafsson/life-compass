# 0032. Preserve both migration histories on main

Accepted 2026-12-22. Supersedes the parallel checkout instructions in [ADR 0023](0023-food-and-household.md) for the exact histories below.

## Context

Both branches end their common history at 0021. The published navigation sequence added missions, wheel ratings and two exercise migrations. Foundation independently added shopping tasks and weekly guides. Two timestamps and file numbers overlap. Drizzle uses timestamps to decide what to apply, so simply sorting the union can silently skip required migrations.

## Decision

Keep the published sequence through 0025 for new databases and existing navigation databases. Append the two foundation SQL files byte-for-byte as 0026 and 0027. Never edit applied rows.

For the default migration folder, an existing entry at index 22 with timestamp 1797760009015 selects a candidate foundation sequence. In the locked, disposable migration snapshot only, order the six independent entries as 0026, 0027, 0022, 0023, 0024, 0025 using consecutive timestamps 1797760009015 through 1797760009020. This preserves foundation databases that applied one or both original migrations. Compare every applied timestamp and SQL hash to the candidate before running pending SQL. Divergence stops migration. Custom migration folders retain their exact declared order.

Both sequences end at index 27 and timestamp 1797760009020. Append future migrations after that point. Keep both orders supported for replay and upgrades.

## Operations and verification

Back up an existing development database before upgrading. Run `pnpm db:migrate` from main, then repeat to verify replay. Retire older migration runners for that database. If validation fails, preserve the original, restore the backup to a separate database and investigate the prefix. Never repair a mismatch by editing the migration table. Upgrading a single database does not combine data from separate databases.

PostgreSQL tests exercise the published prefix and both foundation prefixes, verify preserved weekly data, linked tasks and guide progress, check replay and reject a changed SQL hash. These tests use disposable databases. A full restore of a real application database remains outside this verification.
