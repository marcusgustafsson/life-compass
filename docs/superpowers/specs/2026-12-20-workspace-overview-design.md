# Workspace selection and authorized overview

## Intent and authority

Deliver the next authorized roadmap slice, epic 3.3, on the existing branch/PR. The user has repeatedly asked to proceed through the roadmap and delegated routine implementation decisions. Groups include family/friends; personal data never becomes shared through membership. No new design approval or cloud provisioning is needed for this local slice.

## Approach

Build an authenticated read-only overview over existing personal/group workspaces, with a URL-backed native selector. The combined view is a projection of independently authorized workspaces, never a new workspace or write destination. This uses the existing React Router/Query, Fastify sessions and restricted PostgreSQL RLS stack.

Alternative: introduce goal/calendar widgets now. Rejected because those domains do not exist yet and have their own roadmap phases. Alternative: show group settings as the dashboard. Rejected because personal context and switching need a clear destination. The builder's choice is a compact workspace overview with useful links and real membership metadata, without fabricated progress metrics or empty charts.

## Behavior

- New shell destination Översikt at `/overview`; existing readiness and account/group routes remain intact. Existing sign-in defaults remain `/groups` for compatibility; the overview is available through navigation and direct links.
- `/overview` is Samlad översikt. `/overview/:workspaceId` selects a particular personal or group workspace. URLs preserve selection across refresh/back/forward and through sign-in; no selection is persisted as authorization evidence.
- A visibly labeled native select offers Samlad översikt, Mitt liv, and each accessible group's name. Repeated group names include a distinguishable short workspace ID suffix in the selector only. Selection immediately clears old cards, cancels obsolete queries and loads the requested context. Keep keyboard focus on the select during a context change; expose loading/error via accessible status.
- Each card labels its source, personal/group kind, owner/member role and current member count (personal has one). Personal card explains privacy and links to the account page; group cards link to actual membership management. A selected group has a clear name and context. A combined view shows separate cards, not merged records or total life scores.
- Copy explains that planning content arrives later. No nonfunctional create-goal/calendar controls, fake data, sharing controls, or zero counts for modules that do not exist.
- Invalid UUID, missing or unauthorized workspace never silently falls back to another workspace. It shows a stable Swedish no-access message and a link back to authorized overview. On a read denial, invalidate/evict workspace-list and overview caches, so inaccessible group names do not remain in the selector. A removed group disappears on the next authorization request. Unrelated or another member's personal workspace is inaccessible.

## API and data

Add `GET /api/overview` and `GET /api/overview/:id` within the existing authenticated plugin. Both return `{workspaces: WorkspaceSummary[]}`; single mode returns exactly one or 404. Summary is `{id,kind:'personal'|'group',name:string|null,role:'owner'|'member',groupId:string|null,memberCount:positive integer}`. Personal `name` and `groupId` are null; UI localizes Mitt liv. Group name and ID remain explicit. No other user's identity/email/personal workspace identifier, invitation data or unsupported content is returned.

A database overview store uses `withActor` and one SQL statement per projection, with explicit membership/personal-owner predicates plus existing RLS. A combined response and its counts share a statement snapshot. Current owner/membership relations already have foreign keys; no speculative content tables or migrations. Composite workspace/resource foreign keys are required when content modules introduce child resources; document that boundary instead of falsely marking future content authorization verified.

The client consumes abort signals and keys queries by actor + selected context. It may derive selector choices from a separately authorized combined query; do not render those choices when its authorization/error state is unresolved. After a denied selection, evict private overview data and render only the generic recovery action. Returning to combined fetches fresh authorization. No stale-data placeholder across contexts. Existing logout/cross-tab reset applies to both queries.

## Verification

TDD: restricted-role database/API tests for anonymous denial, personal/group/combined DTOs, two distinct group memberships, outsider and partner-personal denial, absent/invalid ID, removal and ownership transfer, pooled identity reset. Real browser tests cover selector keyboard/mobile accessibility, refresh/back/forward, direct-link sign-in, delayed old responses during rapid switches, and removal without stale selector/card labels. Add a reusable Select control with Storybook keyboard/label/theme checks and inline unique associations. Keep all existing tests green.

No AWS deployment, real Cognito provisioning, content-specific sharing, goal/calendar modules, or workspace writes are included. Phase 3.3 completion is explicitly at the implemented workspace/metadata boundary; content authorization and composite references continue with phase 4+.
