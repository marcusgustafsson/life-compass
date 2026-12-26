# Samtid

A personal and group life OS for family and friends connecting values, annual direction, everyday choices and reflection.

**Status: local planning preview.** Independent accounts/groups, configurable Life Compasses with separate personal and group mission histories, customizable Life Wheels with separate ratings for satisfaction, importance and desired state, immutable history and accessible comparison charts, selected read-sharing, annual plans/goals, milestones and recorded reviews are implemented. Epic 6.1 adds standalone goal history, projects, tasks, subtasks and reusable checklist templates; it is independently reviewed and verified locally. Use fictional `.test` accounts locally. The internal calendar and finite recurring task/event series are implemented, including explicit previews and future-only changes. Live Cognito and AWS hosting remain release work; weekly planning and immutable weekly reflections are independently reviewed and verified locally. Private opt-in in-app reminders and a restricted local delivery worker are independently reviewed and verified locally. Manual assets/liabilities and immutable balance history are independently reviewed and verified locally. Monthly savings intentions and upcoming expenses are independently reviewed and verified locally, including pause/completion, exact currency-separated totals and archive/restore. Source is public; application data is authorization-controlled.

## Start here

For the local two-person household test, start Docker Desktop and run `pnpm beta:local`. Open [the beta on this computer](http://127.0.0.1:4179/beta) in separate regular and private windows. Use fictional information only. Read the [walkthrough and backup instructions](infrastructure/beta/README.md) before updating.

- [Product vision and MVP](docs/product-vision.md)
- [Requirements and original brief](docs/requirements.md)
- [Information architecture and journeys](docs/information-architecture.md)
- [Prioritized roadmap and verification](docs/roadmap.md)
- [Architecture](docs/architecture.md) · [Domain model](docs/domain-model.md)
- [Security](docs/security.md) · [Testing](docs/testing-strategy.md)
- [Design system](docs/design-system.md)
- [AWS and GitHub deployment](docs/deployment.md)
- [Navigation and application shell](docs/information-architecture.md#navigation)
- [Agent instructions](AGENTS.md)

## Development

Requires Node **26.3.0**, pnpm **12.28.0**, and Docker Compose. Dependencies and Actions are pinned. The local database credentials below are fictional, local-only and must never be used in AWS.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d --wait
NODE_ENV=development pnpm db:local-roles
pnpm db:migrate
pnpm dev
```

For an existing development database, back it up and run migrations from main only. See [supported upgrade histories](docs/adr/0032-converging-migration-histories.md) before switching from a feature checkout.

Open http://localhost:5173. Vite proxies `/health`, `/api` and `/auth` to the API at `127.0.0.1:3001`. PostgreSQL listens only on `127.0.0.1:55432`. If that port is occupied, set `KOMPASS_DB_PORT` and adjust database URLs. The API uses `kompass_app`; migrations use `kompass_owner`. Do not substitute the owner URL into the API configuration.

For a populated fictional account, run `pnpm demo:seed` while the app is running (first setup takes about two minutes), then open [Alex Demo](http://localhost:5173/account?demo=1&returnTo=/overview) and choose **Öppna demokontot**. It includes connected examples throughout the implemented areas and a separate group with Sam Demo. Re-running preserves edits and adds missing weekly examples. Try checking off a task in **Att göra idag** and choosing **Dag** or **Vecka** under **Kommande**. **Planerade aktiviteter** jumps directly to the week. Select a workspace to see goal progress and milestones, compare Life Wheel assessments, or explore saved financial history per currency. See the [demo guide](docs/demo-data.md) for what to explore and development-only limits.

To explore the app, choose **Så fungerar Samtid** on the welcome screen or overview. The question marks beside **Riktning**, **Vardag** and **Uppföljning** open the relevant chapter. Expand a destination with **+** for a first step and a tip. Use the information button next to a page heading to read its explanation without losing a draft. To see the purpose of each page as you navigate, enable **Visa korta sidtips** on the last step or in the page explanation. Tips stay in memory until reload or sign-out.

Readiness checks database access and the base account-schema migration floor through the restricted runtime role. Run all committed migrations and functional checks to verify the complete application schema. Liveness remains healthy during a database outage. Dependency failures return only a generic status; no connection details reach the browser. The browser has a five-second request deadline, and the API bounds its readiness response to two seconds.

Public technical endpoints: `/health/live`, `/health/ready`, `/openapi.json`. Account, group and planning routes are documented in OpenAPI. Open `/account` to use fictional `.test` accounts; `/groups` lists your groups; the sidebar selector switches between Mitt liv, Vårt liv and Samlad vy. On mobile choose Meny for the grouped destinations. Profil och inställningar includes display name, sharing and menu density. Each overview card links to its compass, wheel, shared reflections, annual plans, standalone goals, tasks and projects. `/workspaces/:id/goals` includes financial/frequency metrics and immutable history. `/workspaces/:id/tasks` supports title-only inbox capture, dated/assigned tasks, one-level subtasks, checklists and templates; `/workspaces/:id/projects` groups related tasks. Templates create independent copies and task completion never silently completes a goal or another task. Annual plans have independent years, reusable goals, milestones with month navigation/timeline, and immutable period reviews with individual group contributions. Start by adding a life area, then record a reflection. Sharing previews only selected fields; recipients receive a read-only copy. Create an invitation for a second fictional address, then open its link in a separate browser profile/private window. The recipient signs in with that address and explicitly accepts. No email is sent.

Select **Mitt liv** or a group on the overview to see **Senaste livshjulet**. When the latest ratings suggest a question, **Att fundera på** shows one beside the summary. Open the wheel for the full reflection. **Samlad översikt** omits individual wheels. **Mål**, annual planning and weekly planning show the current workspace mission when present. Follow the mission link to edit it in the compass.

Under **Kommande**, choose **Öppna kalender** and select a workspace if prompted. The calendar opens on the selected day or week. Use the right arrow beside **Idag** for next week. On a phone, choose a date to change the timeline and scroll down for the other days. **Planering** toggles saved priorities, workspace tasks without a planned date and unfinished milestones for the selected week. Open **Visa tider och deltagare** for full details when titles are clipped. Short, crowded or irregular days show a chronological list with exact times. The schedule uses Samtid data only.

For **Vår veckostund**, open a group in [Översikt](http://localhost:5173/overview), choose **Veckoplanering** and select the week. **Starta veckostunden** opens the group's check-in and creates a blank weekly plan only if needed. **Öppna min privata vecka** leads to the same dates in Mitt liv. Use the group reflection only for what you choose to share. Review the calendar, edit weekly priorities and assign planned tasks in **Ansvar**. The food and grocery links use that same group and week.

Save form edits explicitly. The group step is saved whenever you change steps. **Pausa veckostunden** returns to the ordinary week. Any current member can select **Fortsätt veckostunden** there, including after reloading or switching devices. If someone moved on, choose **Visa gruppens steg** to pick up their position. This first part of the guide does not produce a historical planning summary.

Open [Mat & inköp](http://localhost:5173/food) after local sign-in and migration through 0027 on main. With one group this opens its collection. With several groups choose the destination. For a private recipe use **Mitt liv → Mat & inköp** from the overview. **Nytt recept** accepts one instruction per line and decimal commas. Leave both amount and unit empty for seasoning to taste. Cooking portions and checks reset on reopening. Group members can edit shared recipes, while favorites stay personal.

Choose **Mat för veckan** from the collection, a recipe or a selected planning week. Opening it from a recipe preselects that recipe when you choose a free day. Use **Ändra middag** to change portions, replace, move, copy, remove or explicitly update a saved recipe version. **Laga middag** opens the recipe as planned. The cooking controls only affect this cooking session.

Expand **Inköpskategori och anteckningar** in the recipe editor and set **Gemensamt inköpsnamn** to the same value in two recipes to confirm a shared ingredient. A renamed row needs confirmation again. Open a quantity under **Veckans ingredienser** to see its contributing meals.

On [Översikt](http://localhost:5173/overview), **Mat & inköp** shows the current week in the workspace's time zone. The combined view uses your only group or, with no groups, your personal workspace. With several groups, choose **Arbetsyta för mat** first. Check the workspace name before adding anything. A specific overview always uses that workspace.

Use **Planera middag** or select a weekday to fill a gap. **Ändra middag** changes the meal or serving count. **Visa recept** opens the saved cooking version. Type a grocery and press Enter, or check off one of the first four remaining items. **Öppna inköpslistan** leads to all items, undo and shopping responsibility. Open a **Middag** link in the day, week or month calendar to reach that meal week.

Open **Inköpslista** from the collection or a selected meal week. Dinners automatically supply their required ingredients. From an open recipe, **Lägg i inköpslistan** adds another copy for a chosen week and serving count without scheduling dinner. Optional ingredients are excluded. Enter a manual item and press Enter, or open **Mängd och kategori** for quantity, unit, a custom store section and an optional matching name. Different recipes and manual rows only sum when the same shopping name and compatible units are confirmed.

Use **Planera inköp** on that list to choose a current workspace member and a shopping date. The date may precede the meal week. **Ändra inköp** updates the same task. **Visa i kalendern** opens the shopping day. The overview shows one open shopping task per workspace and links back to the original list. Use **Uppgifter** to pause, complete, restore or archive the task. Checking groceries and completing a task are independent.

Choose **Till varorna** to jump to the first visible checkbox. Use **•••** for sources, manual edits, removal or **Finns hemma**. Check a row to mark it purchased and use **Ångra** to undo. A changed total needs a fresh check. **Rensa köpta** hides confirmed purchases for this week. Under **Dolda tillägg** you can remove a hidden extra permanently from that week. Changes sync while the list is open and online. A group shares one list per week. Personal lists stay private.

Weekly planning lives at `/workspaces/:id/week` and opens the current week in the workspace time zone. Choose a date to view its Monday-start week, add optional priorities/reasons/context links and recovery intentions, or follow the week's calendar link to schedule time. Each member writes their own contribution. An explicit review preview captures a stable historical snapshot; later edits do not rewrite it. Empty schedules and plans without an annual plan are supported. Group planning never includes a member's private workspace. Apply all committed migrations before trying the weekly flow.

Manual finances live at `/workspaces/:id/finance`. Record assets and liabilities in SEK, EUR or USD; each currency keeps its own exact totals. Currency stays fixed on a record, while amount, title, type and note can be edited. Archive/restore keeps older records available. Preview and explicitly save a dated balance snapshot; later edits do not rewrite history. “Avser datum” is your chosen date, while “Sparad” shows when the manual figures were actually recorded. Existing financial goals retain separate progress and currencies. Savings, upcoming expenses and scenarios remain later work. Reviewed migration0016 is applied locally; run all committed migrations before using this flow.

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

`pnpm build` creates `apps/web/dist` and `apps/api/dist`. To run the built API, supply `DATABASE_URL` and the authentication settings from `.env.example`, then run `node apps/api/dist/server.js`; do not serve the Vite preview server as production infrastructure. The runtime binds to loopback for local development; cloud binding/hosting is a future deployment task.

Stop local services with Ctrl+C and `docker compose down`; the named volume preserves development data. Only use `docker compose down -v` when you deliberately want to delete that local database.

## Quality and current limitations

See [execution evidence](docs/implementation-log.md). GitHub Actions runs formatting, lint, typecheck, unit/component/contract tests, real PostgreSQL integration, build and Chromium E2E. Required check name: `quality`. Branch protection still needs repository configuration; a workflow alone does not enforce it.

Account/session and group authorization with RLS are locally verified. Use fictional data only until the hosted-beta gates are complete. Hosted deployment and operational release gates remain future tasks. CDK definitions are locally verified as described below; this preview is not production-ready. See [account setup and deployment gates](docs/adr/0008-accounts-groups-and-invitations.md). Automated keyboard/focus checks and visual inspection do not constitute a complete screen-reader/WCAG audit.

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

The preview now uses shared design tokens and native Button/StatusMessage primitives. Desktop navigation becomes a keyboard-accessible disclosure on mobile. Start and Anslutning navigate within the existing page; Konto och grupper opens the account/group routes. Workspace navigation opens the current personal/group content and authorized overview projections. The theme follows the operating system. `pnpm test:e2e` verifies light/dark accessibility and mobile navigation as well as real database failure/recovery. Component examples and usage guidance are available in the local Storybook catalog.

## Component catalog

```sh
pnpm storybook
# Open http://localhost:6007
pnpm build:storybook
pnpm test:storybook
```

Storybook 11.0.7 uses the same Button, StatusMessage, Field, Select, Textarea and theme CSS as the application. Fourteen examples document native keyboard activation, disabled/pending actions, loading/ready/error status, empty content local retry composition, labeled fields with hints/errors, and native workspace selection. Docs pages include prop tables and usage/focus guidance. Swedish examples are fictional and require no API, database or AWS credentials. Use the operating system/browser color-scheme preference to inspect light and dark themes; the background tool is disabled so it cannot hide the actual theme.

The static artifact is `storybook-static/`, separate from `apps/web/dist`. `pnpm test:storybook` requires that build and Chromium; it starts a temporary local server on port 6006 and runs 56 example checks (desktop/320px × light/dark), four accessibility-runner coordination checks and five Docs checks. CI runs both build and tests. The Accessibility panel supports interactive inspection; CI explicitly runs axe against the built examples. Screenshots are inspection artifacts, not visual-regression baselines. No Storybook hosting/publishing is configured.

### Private in-app reminders

Reminders are private to each person within the selected workspace and disabled by default. Opting out cancels outstanding reminders; leaving a group also cancels that person's group reminders. Previously delivered inbox entries stay private. Reminders use the original named or fixed-offset source zone and do not move when the workspace zone changes. Unsaved drafts also keep their displayed zone until an explicit conflict reload.

For an existing local Docker volume, add the new restricted worker role without recreating the volume:

```sh
NODE_ENV=development pnpm db:local-roles
```

Run role setup before migrations, including on an existing Docker volume. It requires the local migration-owner URL and refuses production mode, non-loopback hosts and connection-string query/fragment overrides. It validates existing role flags, memberships, object ownership and effective application privileges without changing passwords or grants. An unexpectedly privileged worker is rejected. New Docker volumes initialize both restricted roles from `packages/database/local-init.sql`. Reviewed migration0015 is applied locally; run all committed migrations after role setup on another checkout.

After the reviewed migration is applied, set `WORKER_DATABASE_URL` from `.env.example` and run one batch or keep a separate terminal open:

```sh
pnpm reminders:run
pnpm reminders:run --watch
```

The worker is not started by `pnpm dev`. It accepts development/test mode and the restricted `kompass_worker` role only, processes at most50 candidates, and prints aggregate counts without IDs or reminder text. Watch mode checks every30seconds; Ctrl+C stops new work and lets bounded in-flight work settle. Connections/locks/statements time out after3/2/5seconds. In-app delivery and queue status commit atomically; failures retry after1/5/15/60minutes, then require manual retry or cancellation. No email/push, AWS scheduler or hosted delivery is configured.
