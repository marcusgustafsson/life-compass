# ADR 0037 · Personal check-ins

Local phase 2 decision, subject to product review.

Keep check-ins under a personal owner only. A grant names a single different member in one group. There is no assumption of marriage, age, exclusivity or household primacy in the current membership model. The user identifies their partner explicitly. No grant by default. For local evaluation use the selected current member without an additional pairing workflow. Confirm consent and age policy before a hosted release.

Keep one live grant per entry with cascading foreign keys to both memberships. A grant points to a specific version. Every edit ends the previous grant and updates the version atomically. Deletion removes the row and its grant. Rejoining never restores a deleted grant. Private records remain until their author deletes them. Multiple entries per planning day are allowed. Latest means latest effective local day and then creation order. The personal workspace supplies today's date.

Keep owner and recipient reads separate. Use forced RLS, transaction-local actor identity, and a narrow database function for the latest directed perspective per pair and group. Return only mood, day, energy and needs with audience labels. Never include note, source ID, row count, time of creation, version or historical trend. No check-in snapshots in weekly plans or summaries. Group screens require deliberate reveal by the signed-in person. No background notifications or external analysis. Existing content already seen cannot be recalled.

Require a fresh check when opening or returning to a view. Recheck a visible recipient view every 15 seconds, hide during refresh and on error, cancel stale reads. This is a foreground target under normal scheduling, not a guarantee while a browser is suspended. Server reads after withdrawal must exclude withdrawn data immediately. Review retention, open-screen timing and pairing before release.

Append one migration after the two supported histories in ADR 0032. No backfill or change to weekly contributions. Roll back by disabling the feature and retaining the tables. Keep previous software from writing new records. Test upgrades and replay in disposable databases. Take a backup before upgrading a persistent local database.
