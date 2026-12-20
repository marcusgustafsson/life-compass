# Kompass

A personal and family life OS connecting values, annual direction, everyday choices and reflection.

**Status: local foundation, responsive shell and component catalog implemented.** A Swedish responsive preview checks a real Fastify API and PostgreSQL migration state. No accounts or private planning data exist yet. Source is public; application data will remain authorization-controlled.

## Start here

- [Product vision and MVP](docs/product-vision.md)
- [Requirements and original brief](docs/requirements.md)
- [Information architecture and journeys](docs/information-architecture.md)
- [Prioritized roadmap and verification](docs/roadmap.md)
- [Architecture](docs/architecture.md) · [Domain model](docs/domain-model.md)
- [Security](docs/security.md) · [Testing](docs/testing-strategy.md)
- [Design system](docs/design-system.md)
- [AWS and GitHub deployment](docs/deployment.md)
- [Latest implementation slice](docs/plans/2026-12-20-component-documentation.md)
- [Agent instructions](AGENTS.md)

## Development

Requires Node **26.3.0**, pnpm **12.28.0**, and Docker Compose. Dependencies and Actions are pinned. The local database credentials below are fictional, local-only and must never be used in AWS.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d --wait
pnpm db:migrate
pnpm dev
```

Open http://localhost:5173. Vite proxies `/health` to the API at `127.0.0.1:3001`. PostgreSQL listens only on `127.0.0.1:55432`. If that port is occupied, set `KOMPASS_DB_PORT` and adjust database URLs. The API uses `kompass_app`; migrations use `kompass_owner`. Do not substitute the owner URL into the API configuration.

Readiness checks the committed migration journal through the restricted runtime role. Liveness remains healthy during a database outage. Dependency failures return only a generic status; no connection details reach the browser. The browser has a five-second request deadline, and the API bounds its readiness response to two seconds.

Public technical endpoints: `/health/live`, `/health/ready`, `/openapi.json`. No personal or household endpoints are implemented.

```sh
pnpm test
TEST_DATABASE_URL=postgres://kompass_owner:local_owner_only@127.0.0.1:55432/postgres pnpm test:integration
pnpm typecheck
pnpm lint
pnpm format:check
pnpm build
pnpm exec playwright install chromium
TEST_DATABASE_URL=postgres://kompass_owner:local_owner_only@127.0.0.1:55432/postgres pnpm test:e2e
```

Integration and browser tests create randomly named databases on the **dedicated local test server** and remove only those databases on completion. Never set `TEST_DATABASE_URL` to a production server. E2E starts built API and frontend on temporary ports, tests desktop/mobile, and retains traces on failure. Browser tests include an actual database permission interruption and recovery. No AWS account is needed.

`pnpm build` creates `apps/web/dist` and `apps/api/dist`. To run the built API, supply `DATABASE_URL` and run `node apps/api/dist/server.js`; do not serve the Vite preview server as production infrastructure. The runtime binds to loopback for local development; cloud binding/hosting is a future deployment task.

Stop local services with Ctrl+C and `docker compose down`; the named volume preserves development data. Only use `docker compose down -v` when you deliberately want to delete that local database.

## Quality and current limitations

See [execution evidence](docs/implementation-log.md). GitHub Actions runs formatting, lint, typecheck, unit/component/contract tests, real PostgreSQL integration, build and Chromium E2E. Required check name: `quality`. Branch protection still needs repository configuration; a workflow alone does not enforce it.

Authentication, workspace isolation/RLS, application features and deployment are later tasks. CDK definitions are locally verified as described below. This preview stores no private user data and is not production-ready. Automated keyboard/focus checks and visual inspection do not constitute a complete screen-reader/WCAG audit.

## Hosting

Source: https://github.com/marcusgustafsson/life-compass

Target: the owner's AWS account in Stockholm (`eu-north-1`). Future deployments use GitHub Actions OIDC. No AWS resources or trust roles have been created. See the [deployment assessment](docs/deployment.md) for costs and approval gates.

## Local infrastructure verification

```sh
pnpm test:infra
pnpm infra:synth
```

CDK writes `cdk.out/Kompass-dev-Frontend.template.json` and `cdk.out/Kompass-prod-Frontend.template.json`. Synthesis uses no lookups and needs no AWS account. It does **not** deploy, bootstrap or upload assets. Definitions cover private S3 and CloudFront static hosting only; backend routing, OIDC deployment roles, custom domains and operational release checks are still future work. Never deploy this partial topology as a complete application.

The migration runner serializes concurrent runs and rejects changes to already-applied files. A failed transactional upgrade can be corrected and retried; an applied migration must never be edited. Integration tests use temporary fixture directories/databases and verify data/constraint/grant preservation. See [ADR 0005](docs/adr/0005-local-infrastructure-and-migration-verification.md).

## Application shell

The preview now uses shared design tokens and native Button/StatusMessage primitives. Desktop navigation becomes a keyboard-accessible disclosure on mobile. Start and Anslutning navigate within the existing page; private/shared workspace controls arrive with identity in phase 3. The theme follows the operating system. `pnpm test:e2e` verifies light/dark accessibility and mobile navigation as well as real database failure/recovery. Component examples and usage guidance are available in the local Storybook catalog.

## Component catalog

```sh
pnpm storybook
# Open http://localhost:6007
pnpm build:storybook
pnpm test:storybook
```

Storybook 11.0.7 uses the same Button, StatusMessage and theme CSS as the application. Eight examples document native keyboard activation, disabled/pending actions, loading/ready/error status, empty content and local retry composition. Docs pages include prop tables and usage/focus guidance. Swedish examples are fictional and require no API, database or AWS credentials. Use the operating system/browser color-scheme preference to inspect light and dark themes; the background tool is disabled so it cannot hide the actual theme.

The static artifact is `storybook-static/`, separate from `apps/web/dist`. `pnpm test:storybook` requires that build and Chromium; it starts a temporary local server on port 6006 and runs 32 example checks (desktop/320px × light/dark) plus a docs smoke test. CI runs both build and tests. The Accessibility panel supports interactive inspection; CI explicitly runs axe against the built examples. Screenshots are inspection artifacts, not visual-regression baselines. No Storybook hosting/publishing is configured.
