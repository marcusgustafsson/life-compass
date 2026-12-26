# ADR 0046 — Private beta identity

Local template only. The existing [local beta](0045-local-household-beta.md) remains separate and must never be exposed. A Cloudflare delegation is not evidence that the site is running. No hosting or expenditure is approved.

## Decision and acceptance

Use a standalone Stockholm Cognito Essentials pool for the two-person beta. Only administrators can create users. Require a verified email in the API and an authenticator app at login. Preserve identity by issuer and subject. Retain the pool and review every replacement. Do not copy users or records from development. An application group invitation grants no Cognito access.

Run `pnpm test:infra` and `pnpm beta:identity` to check and synthesize the separate CDK app. The template in `cdk.out/beta-identity/` contains a protected pool, one public code-flow client, a managed login domain and default branding. No credentials, account invitations, DNS records or compute resources. The only callback is `https://samtid.app/auth/callback` and the only logout return is `https://samtid.app/account`. Keep the application's existing PKCE, state, nonce and verified-email checks. Avoid embedding deployment secrets in the web build.

## Remaining rollout

1. Confirm the private AWS profile and account, approve the change set, monthly cost and single-host downtime risk. Select a reviewed application commit including the latest migrations. Keep beta deployment separate from the local launcher and other stages.
2. After approval, use the protected Stockholm stack. Map PublicOrigin, CognitoIssuer, CognitoDomain and CognitoClientId to PUBLIC_ORIGIN, COGNITO_ISSUER, COGNITO_DOMAIN and COGNITO_CLIENT_ID. Use NODE_ENV=production and AUTH_MODE=cognito. Provide SESSION_SECRET and DATABASE_URL separately. Keep the restricted database and API behind the HTTPS endpoint.
3. Review existing apex records for conflicts first. Point only the Cloudflare apex (`@`) at the approved static IP when the host is ready. Preserve MX, TXT and unrelated records. No separate landing page or app subdomain is planned. Test HTTPS before exposing login. Verify off-host encrypted backup recovery, monitoring and rollback before household use.
4. Hide the public signup action in beta and test refusal of direct signup. After authorization, enroll the two accounts individually, verify email ownership before marking addresses verified and rehearse loss of the authenticator. Test actual Cognito login and logout, private reads, group invitation, shared task edits and recovery on separate devices. Do not publish a real-data URL before these checks pass.

A single shared login would conceal authorization faults. Reusing the public registration flow would admit unintended users. The local assertions cover template properties and the separate API tests use a local identity provider. Neither proves AWS service acceptance.
