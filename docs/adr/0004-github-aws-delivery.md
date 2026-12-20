# ADR 0004: Personal GitHub and AWS delivery

Date: 2026-12-20. Status: repository/region accepted by user; runtime topology proposed.

## Context

The user wants source in their personal GitHub and deployment from there to their own AWS account. They explicitly accepted public source visibility and selected Stockholm.

## Decision

Use `marcusgustafsson/life-compass`, GitHub Actions, AWS OIDC, separate dev/prod roles/environments and `eu-north-1`. Approve concrete infrastructure changes/costs before provisioning. Compare Fargate/ALB/RDS against Lambda/HTTP API/RDS before selecting hosted compute.

## Alternatives and tradeoffs

Static AWS keys are operationally simple but persistent and unnecessary. Local-only deployments lack a shared audit trail. The preferred Fargate topology has a significant fixed cost for two users; Lambda reduces idle API cost but adds adapter, database concurrency and networking considerations. See the [cost model](../deployment.md).

## Security and operations

Public source does not expose application data. OIDC trust matches the repository's actual subject format, audience and approved environment; PR jobs have no cloud permissions. GitHub approval availability must be verified if visibility changes. Least-privilege bootstrap and deployment permissions are required; do not grant AdministratorAccess as a shortcut.

## Consequences

No paid infrastructure is authorized merely by accepting this ADR. Obtain account ID, budget and concrete resource approval later. Production must remain gated even if GitHub subscription constraints change.
