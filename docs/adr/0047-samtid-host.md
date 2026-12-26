# ADR 0047 — Single-host private Samtid release

Local implementation. Cloud deployment awaits the target account, cost and repository approvals. Extends [the private login decision](0046-private-beta-identity.md). The only public application hostname is `samtid.app`. A personal or group invitation does not enroll anyone in Cognito. Enrollment is administered separately. Both the API and Cognito reject direct registration for this installation. Keep the two local fictional profiles off the host.

## Topology and trade-offs

Build outside the server. In Stockholm, provision one 1 GB Lightsail Linux server with a static IPv4 and limit SSH to one operator address. A single host trades availability and maintenance time for cost. The API, reminder process, database and Caddy share one network namespace. Only the web ports are published. Use dedicated non-owner roles, loopback PostgreSQL, separate login and migration privileges and persistent volumes. Reserve time to test memory pressure under actual load and recovery. Static limits do not prove the host has enough headroom.

Ship reviewed artifacts through a dedicated private S3 release bucket. The publisher can create an object once per commit. Its exact GitHub subject must be verified before trust is established. Use a protected beta environment restricted to main. An operator independently verifies and activates the approved artifact. The publishing role receives no server, DNS or database permissions.

Use a separate private, versioned backup bucket with server-side encryption, 35 days before expiration and seven days for noncurrent versions. A dedicated hybrid node role can write new dumps. It receives no list, read or delete permission on the bucket. Validate credential refresh in AWS before admitting any personal data. A successful local dump and rehearsal cannot establish remote recoverability.

## Failure boundaries

Pause writers before the update backup. Rehearse restore and migration on a fresh database. Refuse to advance on upload failure, invalid history, a retained session or an unexpected change to an existing value. A successful test permits the normal migration to run. Check the service after launch. If the live migration or health check fails, keep the volumes and investigate. Do not automatically restore an older snapshot, which could reverse privacy changes or overwrite work. For a compatible rollback, reactivate the previous application against the current schema. Retain the old release until the update and the recovery exercise are accepted.

[Commands and release gates](../../infrastructure/host/README.md)
