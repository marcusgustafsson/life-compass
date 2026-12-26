# Samtid private host

[Architecture and recovery boundaries](../../docs/adr/0047-samtid-host.md). See the [roadmap](../../docs/roadmap.md) for deployment progress. No private identity belongs in this directory.

The [bootstrap script](bootstrap.sh) targets the x86-64 Ubuntu 24.04 image. The Ubuntu archive lacks an installation candidate for awscli. The AWS CLI snap requires a profile change that fails under the backup service's NoNewPrivileges setting. The script verifies the official Linux installer against the [AWS signing fingerprint](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) in a temporary keyring before unpacking it. Review any key rotation before changing the pinned fingerprint. On an existing server, check the change set for replacement before changing user data. Repair packages in place and preserve the database.

## Before provisioning

1. Confirm the AWS account, the running cost and repository publication. Prefer an isolated organization member account. Use a short-lived operator session, then verify the exact caller with `aws sts get-caller-identity --profile samtid`. Never use the BRF profile. Confirm the Stockholm availability zone, an active Ubuntu 24.04 blueprint, the current 1 GB public-IPv4 Linux bundle and its actual price before selecting the parameters. Review all costs, including storage, traffic and tax. Configure budget alerts at 50%, 80% and 100% of the approved budget. Alerts do not impose a cap.
2. Run `pnpm test:infra`, `pnpm beta:identity` and `pnpm host:synth`. Inspect the CloudFormation templates under `cdk.out/beta-identity` and `cdk.out/host`. These stacks contain no CDK assets. Use reviewed change sets in eu-north-1, explicitly enable stack termination protection when submitting templates outside the CDK CLI, and reject unexpected replacements. First provision Samtid-beta-Identity and Samtid-Host. Supply LinuxBundle, UbuntuImage and OperatorCidr (one trusted IPv4 /32). Verify actual public ports and host patch status. No wildcard SSH, public PostgreSQL or public app port.
3. Before Samtid-Publisher, verify the existing GitHub OIDC provider and its audience `sts.amazonaws.com`. Create it only if absent. Protect main and restrict the beta GitHub environment to main with release review. Verify the exact environment subject, including immutable IDs where applicable. Supply it as RepoSubject. Configure environment variables SAMTID_PUBLISHER_ARN and SAMTID_RELEASE_BUCKET from the publisher outputs. Only a manual run of CI on main publishes the verified artifact. The publish job never activates it.
4. Confirm the dedicated host can obtain temporary upload credentials. The host template includes a restricted role for Systems Manager hybrid activation. No activation code, agent or credential is embedded. Enroll the node separately, verify its effective credentials and renewal, and test PutObject and the denial of reads and deletes using disposable objects. If registration or renewal fails, stop and correct the role or credential delivery. Do not copy administrator credentials to the host.
5. In Cloudflare, review existing records before creating the apex A record at the static IP. Use DNS only for initial Caddy certificate issuance. If proxying later, require Full (strict) and never cache private responses. Verify the certificate from outside the host. A blank record set is not permission to change other DNS records.

## Release and data

Local rehearsal from the repository root with Docker and the pinned Node and pnpm versions:

```sh
out=$(mktemp -d)
pnpm host:pack "$out/samtid.tar.gz"
pnpm host:check "$out/samtid.tar.gz"
```

The check uses a fresh random project, temporary credentials, loopback HTTPS with a local certificate, a fake Cognito endpoint and a local stand-in for S3 that tests success and failure. It tears down only its own volumes. It cannot certify external accounts, public TLS, off-host recovery or capacity. Never run this test against live data.

On the approved server keep a root-only `/etc/samtid/host.env` outside release directories. Set COMPOSE_PROJECT_NAME to `samtid`, BACKUP_BUCKET from Samtid-Host, and COGNITO_ISSUER, COGNITO_CLIENT_ID and COGNITO_DOMAIN from Samtid-beta-Identity. Generate four independent, random hex values (at least 32 bytes each) for OWNER_PASSWORD, APP_PASSWORD, WORKER_PASSWORD and SESSION_SECRET once on the host. Preserve them across deployments. Use the same values for recovery in an approved secrets vault. Do not log them. Leave SAMTID_SITE and test port overrides unset. Use Docker log rotation and monitor disk usage.

Use a separate operator to download `releases/<commit>.tar.gz` from the release bucket, verify the digest against the reviewed workflow and transfer it over host-key-verified SSH. Extract into a fresh root-owned directory under `/opt/samtid/releases`. From there use the approved environment and lock. Choose first only for a new empty volume. Never issue an unguarded compose up to upgrade.

```sh
set -a
. /etc/samtid/host.env
set +a
flock -w 1800 /run/samtid-release.lock bash activate.sh update
```

For the first installation replace `update` with `first`. After success atomically point `/opt/samtid/current` at the new release. Install the two supplied systemd units under /etc/systemd/system, reload systemd, enable and start the timer. Verify a timer run, alert delivery on failure and an actual independent restore from S3 on a separate host. The update rehearsal validates the local dump that was uploaded. It does not retrieve the remote copy. Preserve the previous release, all database volumes and the deployment logs if any step fails.

Test managed login, MFA, blocked registration, logout, a private workspace and two-person shared access with authorized accounts. The hosted database starts empty. Before using real records, verify device access, recovery time, acceptable data loss and resource usage. Do not import the local test household.

## Reminder notifications (optional)

See [ADR 0052](../../docs/adr/0052-reminder-push-notifications.md). Generate one key pair on the host and add both lines to `/etc/samtid/host.env`. Preserve them across deployments: replacing the pair silently invalidates every registered device. If the worker rejects the private key as invalid, generate a new pair.

```sh
node -e "const c=require('node:crypto').createECDH('prime256v1');c.generateKeys();console.log('VAPID_PUBLIC_KEY='+c.getPublicKey('base64url')+'\\nVAPID_PRIVATE_KEY='+c.getPrivateKey('base64url'))"
```

Without these values the setting stays hidden and reminders reach only the in-app inbox. The worker needs outbound HTTPS to the Apple, Google, Mozilla and Windows push services.
