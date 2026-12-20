# Kompass

A personal and family life OS connecting values, annual direction, everyday choices and reflection.

**Status: product and architecture foundation. No application is implemented yet.** The source repository is public; personal and household content will be private and authorization-controlled.

## Start here

- [Product vision and MVP](docs/product-vision.md)
- [Requirements and original brief](docs/requirements.md)
- [Information architecture and journeys](docs/information-architecture.md)
- [Prioritized roadmap and verification](docs/roadmap.md)
- [Architecture](docs/architecture.md) · [Domain model](docs/domain-model.md)
- [Security](docs/security.md) · [Testing](docs/testing-strategy.md)
- [Design system](docs/design-system.md)
- [AWS and GitHub deployment](docs/deployment.md)
- [Next implementation slice](docs/plans/2026-12-20-engineering-foundation.md)
- [Agent instructions](AGENTS.md)

## Development

The planned stack is pnpm, TypeScript, React/Vite, Fastify and PostgreSQL. There are no install, dev or test scripts yet. Phase 1 will provide a pinned toolchain, Docker Compose, migrations and verified startup commands. Do not assume the tool versions installed on the author's machine are project requirements.

The first checkpoint delivers a Swedish application status screen backed by a real API/database readiness check, with deterministic tests and CI. Identity and workspace authorization follow before any private content is stored.

## Hosting

Source: https://github.com/marcusgustafsson/life-compass

Target: the owner's AWS account in Stockholm (`eu-north-1`). GitHub Actions will use OIDC. No AWS resources or deployment credentials have been created. See the deployment document for architecture options, illustrative costs and approval gates.
