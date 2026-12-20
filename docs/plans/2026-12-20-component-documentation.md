# Phase 2.2: Component documentation

Spec: docs/requirements.md, docs/design-system.md and roadmap epic 2.2.

## Global constraints

Use existing native Button and StatusMessage components and the actual theme stylesheet. Swedish example UI, English developer guidance. No private data, API mocking, new business features or cloud publishing. Keep the existing worktree/PR because earlier slices are still unmerged. Storybook is a separate local/static developer artifact and must not enter the application bundle.

### Task 1: Build and verify the component catalog

Files: apps/web/.storybook/_, apps/web/.storybook/stories/_.stories.tsx, component-tests/*, playwright.storybook.config.ts, package manifests/lockfile, CI and documentation.

Interfaces: Storybook imports the same components and semantic tokens as the web app. Playwright serves the built catalog and checks real story frames; it uses no database. Existing application tests remain independent.

1. Install pinned compatible Storybook React/Vite, docs and accessibility tooling; configure a separate static build with telemetry disabled. Write browser tests expecting the documented examples, native keyboard activation, disabled behavior and error recovery. Build the empty catalog, then run tests.
   Expected: catalog acceptance fails because required stories do not exist.
2. Add documented Button default/disabled/pending stories, StatusMessage loading/ready/error stories, and empty/retry composition examples. Empty content is a plain semantic section, not a new domain component. Use the existing system light/dark theme.
   Expected: built catalog tests pass for keyboard interactions, status semantics, 320px layout and axe scans in light/dark themes. Disabled controls do not activate; Enter and Space activate the enabled control; retry retains focus.
3. Add build and browser verification to CI. Document commands, props, keyboard/focus behavior, state usage and the limits of automated accessibility checks. Inspect focused controls visually.
   Expected: full local suite, typecheck, lint, formatting, production build and Storybook build/tests pass. Existing readiness regressions remain green.
4. Independent final review, resolve important findings with red–green tests, publish the existing branch/PR and record actual GitHub CI evidence.
   Expected: quality passes on GitHub, roadmap 2.2 verified; next task is 3.1 identity and onboarding.

Verification command: pnpm test:storybook (built catalog required). Additional regression commands: pnpm test, pnpm test:infra, pnpm test:integration, pnpm test:e2e, pnpm typecheck, pnpm lint, pnpm format:check, pnpm build, pnpm build:storybook.

## Execution record

RED: the empty static catalog built successfully; all eight desktop-light acceptance cases failed because the required examples were absent. Stories live beside the web-owned Storybook config and import public design-system exports, keeping documentation dependencies out of the reusable package.

GREEN: all 33 catalog checks pass (eight stories × four viewport/theme combinations, plus a built Docs smoke test). The smoke test initially assumed bare story-heading accessible names; Storybook includes its permalink label, so selectors now target the documented heading role/level and suffix. Prop tables were verified for Button and StatusMessage. A sandbox-only file-watcher error in docgen disappeared when building with the required filesystem permissions; no generator was disabled.

Regression verification: 17 API/component/contract tests, 10 PostgreSQL integration tests, 4 CDK assertion tests and 4 built app browser tests passed. Typecheck, lint, formatting, application build, Storybook build and credential-free CDK synthesis passed. App asset hashes remained unchanged after the catalog integration. Visual review covered unobscured button focus on mobile dark and retry focus on desktop light. No complete manual screen-reader audit is claimed.

The developer-only Storybook build reports large Docs/axe chunks. These are isolated from the application artifact; no size threshold is raised to hide the warning. See ADR 0007 for the built-catalog testing decision. Final review and GitHub CI evidence are pending.
