# Kompass – Personal & Family Life OS

## 1. Your role

Act as a senior product designer, software architect, DevSecOps engineer and full-stack software engineer.

Help me design and implement a production-quality application called Kompass.

Take ownership of technical execution, challenge unnecessary complexity and suggest alternatives when they offer meaningful improvements.

We are building a long-term, maintainable product, not a disposable proof of concept.

Work incrementally and collaboratively. Make architectural decisions explicit, document them and communicate significant tradeoffs.

Test-driven development, security, maintainability and a high-quality user experience are fundamental requirements.

---

## 2. Product vision

Kompass is a personal and family life management platform designed to help people live intentionally, based on their values, priorities and long-term ambitions.

The purpose is not to maximize productivity, but to help users spend their time, energy and resources on what matters most.

The application should connect:

Life vision → Values and roles → Long-term goals → Annual planning → Quarterly priorities → Weekly planning → Daily actions → Reflection

Kompass should combine the following concepts into a coherent product:

- Personal life planning.
- Family organization.
- Values-based planning inspired by The 7 Habits of Highly Effective People.
- Goal management.
- Annual planning and year wheels.
- Life wheel assessments.
- Weekly and daily planning.
- Task and project management.
- Shared calendars.
- Financial planning.
- Travel and experiences.
- Reflection and personal development.

The product should help users answer:

- How do I want to live my life?
- What is genuinely important to me?
- What do we want to achieve together?
- Are our current priorities aligned with our values?
- What should we focus on this year?
- How are we progressing?
- What should we change?

### Existing prototype

An interactive concept prototype is available at:

https://kompass-life-os-mg.rare-spool-3490.chatgpt.site

Use this prototype as a reference for:

- Product concept.
- Information architecture.
- Navigation.
- Visual identity.
- Dashboard.
- Life Compass.
- Life Wheel.
- Annual planning.
- Personal and shared workspaces.
- Goal management.
- Reflections and historical progress.

Improve the prototype where appropriate rather than reproducing every implementation detail.

The prototype contains illustrative data and currently uses browser-local storage. It is not the intended production architecture.

If prototype access is unavailable, use this specification as the primary reference.

---

## 3. Product principles

- Calm, intentional and human-centered.
- Flexible rather than overly prescriptive.
- Private by default.
- Shared planning without sacrificing individual autonomy.
- Meaningful progress rather than unnecessary gamification.
- Qualitative reflection is just as important as measurable progress.
- Information should be connected rather than isolated across independent modules.
- Minimize the effort required to maintain the system.
- Avoid turning life planning into an additional source of stress.
- Favor clear, useful functionality over feature quantity.
- Allow users to shape the application around their own lives.

Not everything in life needs to be measured.

Avoid generating simplistic life scores, competitive rankings or guilt-inducing progress indicators.

---

# PART I – PRODUCT REQUIREMENTS

## 4. Users, households and workspaces

The application must support multiple users and households.

Each user should have:

- A personal workspace.
- Access to one or more shared workspaces.
- A combined dashboard displaying information they are authorized to access.

Initial use case:

- Marcus has a personal workspace.
- Alexandra has a personal workspace.
- Both belong to a shared family workspace.

The domain model must support additional users and households without requiring changes to the underlying architecture.

Users should be able to create personal or shared:

- Life compasses.
- Life wheel assessments.
- Annual plans.
- Goals.
- Projects.
- Tasks.
- Calendar events.
- Savings goals.
- Dreams.
- Travel plans.
- Reflections.

Users should be able to switch between:

- My life.
- Our life.
- Combined overview.

Private content must never be exposed to other household members without explicit sharing.

Sharing individual resources should eventually be supported, without requiring the user to expose their entire private workspace.

Default to strict workspace isolation and define explicit resource-sharing rules.

Never rely solely on frontend filtering for authorization.

---

## 5. Onboarding

Create a guided onboarding experience that allows users to:

- Create a personal account.
- Set up a personal workspace.
- Create or join a household.
- Invite a partner or family member.
- Define initial life areas.
- Reflect on personal values and priorities.
- Set initial short-term and long-term goals.
- Create their first annual plan.

Allow users to skip nonessential onboarding steps and return to them later.

Avoid forcing a comprehensive life assessment before the application becomes useful.

---

## 6. Dashboard

Create a personalized and customizable dashboard providing an overview of:

- Today's tasks.
- Upcoming calendar events.
- Weekly priorities.
- Current personal and shared goals.
- Annual and quarterly progress.
- Upcoming milestones.
- Items requiring attention.
- Latest reflections.
- Life Wheel.
- Savings goals.
- Upcoming trips and experiences.

Support:

- Personal dashboard.
- Shared household dashboard.
- Combined dashboard.
- Configurable widgets.
- Widget visibility.
- Widget ordering.

Start with a carefully designed default dashboard before introducing advanced customization.

Dashboard data must always reflect the selected workspace and the user's actual permissions.

The dashboard should provide actionable insight rather than becoming an overwhelming collection of charts.

---

## 7. Life Compass

Inspired by the principles of The 7 Habits of Highly Effective People.

Users should be able to define:

- Personal mission statement.
- Shared family mission statement.
- Core values.
- Personal principles.
- Life roles.
- Life areas.
- Long-term vision.
- What they want more of in their lives.
- What they want less of in their lives.
- Personal boundaries and priorities.

Life areas and roles must be configurable rather than hardcoded.

Example life areas:

- Family and parenting.
- Relationships.
- Health and well-being.
- Career.
- Leadership and contribution.
- Financial freedom.
- Experiences and adventure.
- Personal development.
- Recovery.

Each life area may contain:

- A description of what the area means to the user.
- A desired future state.
- Personal principles.
- Associated goals.
- Associated activities.
- Qualitative reflections.

Allow users to define a shared family compass together without automatically exposing their individual private compasses.

---

## 8. Life Wheel

Build an interactive Life Wheel inspired by the Wheel of Life concept.

For each life area, users should be able to reflect on:

- Current satisfaction.
- Personal importance.
- Desired future state.
- Current priorities.
- Qualitative reflections.
- Potential improvements.

Support:

- Interactive radar or equivalent visualizations.
- Individual life wheel assessments.
- Shared family life wheel assessments.
- Historical snapshots.
- Comparison between different assessments.
- Visualization of changes over time.
- Selective sharing of personal reflections.

A user should be able to reflect privately before deciding what they want to discuss or share with their partner.

Individual assessments must never become shared automatically.

Do not treat life wheel scores as objective measurements of performance, health or well-being.

---

## 9. Annual planning

Annual planning is one of the most important product differentiators.

It must be treated as a central domain capability, not a secondary calendar feature.

Each individual and shared workspace should be able to create an independent annual plan for any year.

### Annual planning structure

An annual plan should include:

- Annual vision.
- Theme of the year.
- Key priorities.
- Things to give more space to.
- Things to give less space to.
- Annual goals.
- Quarterly themes.
- Quarterly priorities.
- Monthly milestones.
- Planned experiences.
- Calendar activities.
- Scheduled reviews and check-ins.

### Individual and shared planning

Each household member should be able to create a private annual plan.

Together, household members should be able to create a separate shared annual plan.

Individual plans may contain different priorities, ambitions and goals.

The shared annual plan should represent intentionally agreed priorities rather than an automatic combination of private plans.

Allow users to selectively bring individual ambitions into the shared planning process.

### Guided annual planning

Provide a guided annual planning experience that can include questions such as:

- What was meaningful during the previous year?
- What do I want to change?
- What do we want our everyday life to look like?
- What matters most to us as a family?
- What experiences do we want to prioritize?
- What would make this year feel meaningful?
- What do we want to spend less time on?
- What decisions do we need to make together?
- Which long-term ambitions deserve attention this year?

The outcome should be an editable annual plan rather than a static questionnaire response.

### Annual planning views

**Annual Overview**

- Annual vision and theme.
- Key priorities.
- Annual goals.
- Milestone progress.
- Quarterly overview.
- Upcoming events.
- Items requiring attention.
- Upcoming check-ins.
- Access to personal and shared plans.

**Year Wheel & Planning**

- Interactive circular visualization of the twelve months.
- Alternative chronological timeline.
- Quarterly themes.
- Monthly detail views.
- Milestones and calendar events.
- Responsible person.
- Target dates.
- Status.
- Associations with goals and projects.

**Annual Review**

- Progress by quarter.
- Completed, upcoming and overdue milestones.
- Goals and their progress.
- Monthly, quarterly and annual check-ins.
- Historical progress snapshots.
- Comparison with previous reviews.
- Qualitative reflections.

### Milestones

Each milestone should support:

- Title.
- Description.
- Life area.
- Responsible person or shared ownership.
- Target date.
- Status.
- Completion date.
- Definition of success.
- Linked goal.
- Linked project or tasks where applicable.

Suggested statuses:

- Planned.
- In progress.
- Needs attention.
- Completed.
- Paused.

Overdue status should be calculated from target dates and actual status rather than manually maintained as a separate source of truth.

Progress calculations must be transparent and must not imply that completing every milestone is the only measure of a successful year.

### Annual review history

When a review is recorded, preserve an immutable snapshot of the relevant annual plan, goal progress and milestone statuses.

Support explicit review periods independently of the date the review is conducted.

For example, a Q1 review can be recorded in April.

Never reconstruct historical progress from current values.

Support:

- Individual monthly reviews.
- Shared monthly reviews.
- Quarterly reviews.
- Annual reflections.
- Contributions from different household members.
- Historical comparisons.
- Next-step decisions.

Make it easy to revise the future plan without rewriting previously recorded history.

---

## 10. Long-term vision and dreams

Create a vision board and bucket list for:

- Long-term dreams.
- Travel destinations.
- Lifestyle ambitions.
- Family experiences.
- Future home projects.
- Career ambitions.
- Financial freedom.
- Personal development.

Support:

- Images.
- Links.
- Notes.
- Indicative budgets.
- Target years.
- Personal and shared ideas.
- Conversations around shared dreams.

Users should be able to convert a dream into a concrete goal or project without losing its original motivation.

Support planning horizons beyond the current year, including multi-year ambitions.

Ideas should not automatically become commitments.

---

## 11. Goals

Support both measurable and qualitative goals.

Goal types:

- Financial targets.
- Numerical targets.
- Milestone-based goals.
- Frequency-based goals.
- Qualitative goals.

Each goal should support:

- Title.
- Description.
- Motivation.
- Life area.
- Workspace.
- Ownership.
- Start date.
- Target date.
- Current and target values where applicable.
- Measurement unit.
- Milestones.
- Linked projects.
- Linked tasks.
- Progress updates.
- Historical progress.
- Association with one or more annual plans.

Goals must have appropriate progress calculations based on their type.

Do not combine fundamentally incompatible goal metrics into misleading aggregate scores.

Support goal status and historical updates.

Allow goals to be paused, revised, completed or archived.

---

## 12. Projects, tasks and checklists

Support lightweight project and task management with:

- Quick capture.
- Inbox.
- Personal tasks.
- Shared tasks.
- Checklists.
- Subtasks.
- Recurring tasks.
- Due dates.
- Planned execution dates.
- Priorities.
- Responsible person.
- Reminders.
- Links to life areas, goals, milestones and projects.

Make it possible to capture an idea or task immediately and organize it later.

Tasks should be usable independently, without requiring every task to belong to a project or goal.

Support reusable checklist templates for activities such as:

- Travel preparations.
- Home projects.
- Annual planning.
- Weekly planning.
- Recurring household activities.

Avoid reproducing the complexity of enterprise project management tools.

---

## 13. Weekly planning

Create a weekly planning experience inspired by values-based prioritization and Habit 3.

Users should be able to:

- Reflect on the previous week.
- Identify the next week's most important outcomes.
- Select priorities for different life areas.
- Review annual and quarterly goals.
- Schedule tasks and activities.
- See personal and shared calendars.
- Plan time for recovery and important activities.
- Identify potential conflicts or overload.

Support:

- Individual weekly planning.
- Shared household weekly planning.
- Weekly calendar view.
- Timeboxing.
- Weekly priorities.
- Weekly reviews.

Help users distinguish genuinely important activities from urgent but less important tasks.

Do not automatically fill every available hour with tasks.

---

## 14. Calendar

Create an internal calendar supporting:

- Daily, weekly and monthly views.
- Personal and shared events.
- Recurring events.
- Participants.
- Color coding by person and category.
- Reminders.
- Milestones.
- Scheduled tasks.
- Review appointments.

Prepare an integration architecture for:

- Microsoft Outlook / Microsoft Graph.
- Google Calendar.
- iCal / ICS subscriptions.

Start with an internal calendar and revocable, scope-limited ICS subscriptions.

Implement external two-way synchronization as a later phase.

Two-way synchronization must address:

- OAuth consent.
- Secure token storage.
- External event identifiers.
- Source-of-truth decisions.
- Conflict resolution.
- Idempotency.
- Synchronization cursors.
- Event deletion.
- Retry handling.
- Recurring events.
- Time zones and daylight saving time.
- Privacy controls.

External work calendars should support sharing availability without exposing private meeting details.

Do not connect external calendars or accounts without explicit user consent.

---

## 15. Habits and routines

Support personal and shared recurring routines, including:

- Daily routines.
- Weekly routines.
- Household activities.
- Health-related routines.
- Personal development.
- Family activities.

Users should be able to define their own cadence and track completion.

Avoid unnecessary streak pressure, gamification and guilt-inducing notifications.

Users must be able to pause or adjust routines when their circumstances change.

Basic recurring tasks should be implemented before creating a more advanced habit-tracking module.

---

## 16. Finance

Create a financial planning module rather than an accounting system.

Support:

- Personal savings goals.
- Shared savings goals.
- Assets and liabilities.
- Net worth history.
- Monthly savings.
- Financial milestones.
- Long-term capital projections.
- Configurable assumptions and scenarios.
- Upcoming major expenses.

Integrate financial goals into the annual and multi-year planning experience.

Initially, use manually entered values.

Banking integrations are outside the MVP.

Never present forecasts as guaranteed outcomes.

---

## 17. Travel and experiences

Create personal and shared travel planning functionality.

Support:

- Travel bucket list.
- Planned trips.
- Potential destinations.
- Trip dates.
- Estimated budgets.
- Savings goals.
- Accommodation and transport information.
- Notes and links.
- Packing checklists.
- Preparation tasks.
- Documents where appropriate.

Integrate trips with:

- Annual plans.
- Calendar.
- Savings goals.
- Projects and checklists.

Start with lightweight trip planning and expand based on actual usage.

Sensitive travel documents must have explicit privacy controls and secure storage.

---

## 18. Reflections and reviews

Support:

- Personal journaling.
- Daily reflections where desired.
- Weekly reviews.
- Monthly reviews.
- Quarterly reviews.
- Annual reviews.
- Shared family reflections.

Support configurable reflection templates, historical comparison and appropriate privacy boundaries.

Example reflection questions:

- What worked well?
- What gave me energy?
- What took energy?
- Did I live according to my values?
- What needs attention?
- What should I prioritize next?

Shared reflections should allow individual contributions, shared conclusions and actionable next steps.

Maintain an accessible history without forcing users to quantify every aspect of their lives.

---

## 19. AI Assistant – future capability

Prepare the architecture for an optional AI assistant that can:

- Help users reflect on their priorities.
- Support annual and weekly planning.
- Suggest practical next steps.
- Identify neglected goals.
- Summarize progress.
- Help users evaluate tradeoffs.
- Convert ideas into structured plans.
- Support travel planning.
- Help prepare individual and shared reviews.

AI must respect all workspace and resource-level permissions.

Do not send private information to an AI provider without an appropriate consent flow.

AI must suggest rather than automatically make consequential changes.

The core product must work independently of AI capabilities.

---

# PART II – TECHNICAL ARCHITECTURE

## 20. Architecture principles

Build a modular monolith with clear domain boundaries.

Avoid unnecessary microservices, abstraction layers and premature optimization.

Prioritize:

- Type safety.
- Explicit domain models.
- Maintainability.
- Security.
- Separation of concerns.
- Testability.
- Reasonable operational costs.
- Clear ownership of data and business logic.

Use domain-specific modules with well-defined interfaces.

Prefer extracting services when there is an demonstrated architectural or operational need, not in anticipation of hypothetical scale.

---

## 21. Frontend

Preferred technology stack:

- React.
- TypeScript.
- Vite.
- React Router.
- TanStack Query.
- CSS Modules.
- CSS Custom Properties.
- Custom design system.
- Storybook.
- Progressive Web App.

Use TanStack Query for server state.

Prefer local React state for local interaction and avoid unnecessary global state management.

Do not use:

- Tailwind CSS.
- shadcn/ui.
- Material UI.
- Bootstrap.
- Prebuilt UI component libraries.

Build accessible React components from semantic HTML and modern CSS.

Evaluate narrowly scoped libraries for complex functionality such as calendar rendering, charts or date handling only when they provide meaningful value without compromising the custom design system.

Document significant library choices.

---

## 22. Backend

Preferred technology stack:

- Node.js.
- TypeScript.
- Fastify.
- REST API.
- OpenAPI.
- Zod.
- PostgreSQL.
- Drizzle ORM.

Use explicit domain models and meaningful business abstractions.

Separate:

- Domain logic.
- Application and use-case logic.
- Persistence.
- API transport.
- External integrations.

Separate API contracts from database models and frontend presentation.

Prefer strict TypeScript and avoid the use of any unless genuinely necessary and documented.

Example backend modules:

    modules/
      identity/
      workspaces/
      life-compass/
      life-wheel/
      annual-planning/
      goals/
      projects/
      tasks/
      habits/
      calendar/
      finance/
      travel/
      dreams/
      journals/
      reviews/
      notifications/

Do not introduce a domain module until it has a meaningful responsibility.

---

## 23. Repository structure

Use a pnpm workspace monorepo.

Suggested structure:

    apps/
      web/
      api/
      workers/

    packages/
      design-tokens/
      design-system/
      domain/
      database/
      contracts/
      calendar-integrations/
      config/

    infrastructure/
      bin/
      stacks/

    docs/
      adr/

    .github/
      workflows/

    AGENTS.md
    README.md

The design system must remain independent of domain-specific business logic.

Shared packages should contain genuinely reusable functionality rather than becoming unstructured dumping grounds.

Do not create empty packages, abstractions or infrastructure solely to match the proposed structure.

Evolve the structure as actual requirements emerge.

---

## 24. Data model

Use PostgreSQL as the primary application database.

Initial domain entities may include:

- users
- workspaces
- workspace_members
- workspace_invitations
- life_areas
- life_roles
- principles
- mission_statements
- life_wheel_assessments
- life_wheel_entries
- annual_plans
- annual_priorities
- quarterly_plans
- milestones
- goals
- goal_updates
- projects
- tasks
- checklist_items
- calendar_events
- calendar_connections
- habits
- habit_logs
- dreams
- trips
- savings_goals
- savings_entries
- reviews
- review_snapshots
- review_contributions
- journal_entries
- notifications

Most user-owned resources should reference a workspace.

Define:

- Entity ownership.
- Membership.
- Authorization rules.
- Foreign key relationships.
- Domain invariants.
- Unique constraints.
- Appropriate indexes.
- Lifecycle and archival behavior.
- Historical data semantics.

An annual plan must be uniquely associated with its workspace and year.

Prevent unintended associations between resources in different workspaces.

If cross-workspace associations are supported later, they must follow explicit sharing rules and must not expose unauthorized information.

Maintain historical snapshots separately from mutable current state.

Use database migrations for all schema changes.

Avoid overdesigning the complete future schema before implementing the relevant domain modules.

---

## 25. AWS infrastructure

Use AWS CDK with TypeScript for Infrastructure as Code.

The preferred target architecture includes:

### Frontend

- Amazon S3 for static frontend hosting.
- Amazon CloudFront.
- Amazon Route 53.
- AWS Certificate Manager.

### Identity

- Amazon Cognito.

### Backend

- Amazon ECS Fargate.
- Application Load Balancer.
- Amazon ECR.
- Amazon RDS for PostgreSQL.

### Asynchronous processing

- Amazon EventBridge.
- Amazon SQS.
- AWS Lambda for suitable background jobs.

### Storage and security

- Amazon S3 for private documents and assets.
- AWS Secrets Manager.
- AWS IAM.
- Encryption using appropriate AWS-managed or customer-managed keys.

### Observability

- Amazon CloudWatch.
- Structured application logs.
- Metrics.
- Alarms.
- OpenTelemetry where appropriate.

Use a European AWS region where appropriate.

Evaluate the fixed costs of Fargate, RDS, ALB and NAT Gateway against a lower-cost serverless alternative before finalizing the initial deployment topology.

Provide a cost estimate and document relevant tradeoffs.

Prefer a practical setup that is suitable for the initial household use case while remaining extensible.

Do not overengineer infrastructure for hypothetical traffic.

Create isolated development and production environments.

Use private networking and least privilege where appropriate.

Do not provision paid infrastructure or deploy to a production AWS account without explicit approval.

Infrastructure definitions, CDK synthesis and infrastructure tests may be developed locally before deployment.

---

## 26. Local development

Provide a straightforward local development environment.

Support:

- Local frontend development.
- Local backend development.
- Local PostgreSQL.
- Docker Compose where appropriate.
- Database migrations.
- Deterministic fictional seed data.
- Automated test environments.
- Documented startup commands.

The core application should be possible to develop and test without requiring a live AWS account.

External services should have explicitly configured development adapters or test doubles where appropriate.

Development authentication shortcuts must never be available in production.

Use realistic but clearly fictional demo data.

Never use real household data in automated tests.

---

## 27. Security and privacy

Security must be part of the architecture from the beginning.

Implement:

- Secure authentication.
- Strong workspace-based authorization.
- Resource-level access controls where needed.
- Database-level authorization as defense in depth.
- PostgreSQL Row Level Security where appropriate.
- Least privilege IAM policies.
- Encryption in transit and at rest.
- Secure storage of external integration credentials.
- Input validation.
- Secure file access.
- Rate limiting.
- Relevant audit trails.
- Backup and recovery.
- Data export.
- Account and data deletion.

Use secure defaults and fail closed.

The API must validate membership and permissions for every relevant operation.

If Row Level Security is used, carefully manage authorization context with connection pooling and transactions.

Ensure that privileged database roles do not unintentionally bypass authorization controls in normal application requests.

Private content must not leak through:

- Dashboard aggregations.
- Search.
- Notifications.
- Logs.
- Exports.
- Calendar integrations.
- Historical reviews.
- AI functionality.
- Cached frontend state.

Clear or correctly scope cached data when changing users or workspaces.

Create automated negative authorization tests, not only successful access tests.

Do not expose secrets in source code, frontend bundles, logs or Git history.

---

## 28. CI/CD

Use GitHub Actions for continuous integration and deployment.

Use OIDC and short-lived AWS credentials for deployment.

Avoid long-lived AWS access keys.

Support:

- Pull request validation.
- Automated tests.
- Type checking.
- Linting.
- Build verification.
- Database migration validation.
- Infrastructure synthesis and validation.
- Deployment to approved environments.
- Rollback or recovery procedures.

Use branch protection and required quality checks.

Production deployment must require the appropriate approval and passing release checks.

---

# PART III – DESIGN SYSTEM

## 29. Design direction

Kompass should have a calm, refined and personal visual identity.

Prefer a Scandinavian-inspired design direction with:

- Forest green.
- Sage.
- Warm neutral backgrounds.
- High-quality typography.
- Restrained use of color.
- Generous but purposeful whitespace.
- Clear information hierarchy.
- Consistent layouts.

The application should feel like a personal life planning tool rather than enterprise administration software.

Use realistic imagery where it contributes to the experience, such as vision boards and travel planning.

Avoid:

- Decorative visual noise.
- Unnecessary badges.
- Redundant headings.
- Overly dense dashboards.
- Inconsistent component styling.
- Excessive cards and nested containers.
- Meaningless gamification.

Treat the existing prototype as visual inspiration while improving usability and consistency.

---

## 30. Custom design system

Build and own the design system.

Do not depend on Tailwind CSS, shadcn/ui or prebuilt component libraries.

Establish:

- Primitive design tokens.
- Semantic design tokens.
- Theme tokens.
- Typography.
- Color system.
- Spacing scale.
- Layout rules.
- Responsive breakpoints.
- Elevation.
- Border radii.
- Focus states.
- Motion principles.

Use CSS Custom Properties and CSS Modules as the styling foundation.

Build accessible React components from semantic HTML.

Start with reusable primitives and composable patterns:

- Button
- Input
- Textarea
- Select
- Checkbox
- Radio
- Switch
- Dialog
- Dropdown
- Card
- Badge
- Progress
- Tabs
- Navigation
- Table
- Empty state
- Skeleton
- Toast
- Calendar components
- Chart primitives

Do not build the complete component catalog before the product needs it.

Develop components as part of real vertical slices and generalize them when appropriate.

Document components and usage through Storybook.

Test keyboard navigation, interaction states and accessibility.

Support responsive desktop and mobile layouts.

Use WCAG 2.2 AA as the accessibility target.

Support theme expansion, including dark mode, without tying component styles to specific hardcoded colors.

### Language

The initial UI language should be Swedish.

Prepare the application for internationalization.

Code, documentation, domain terminology and architectural decisions should be written in English.

---

# PART IV – ENGINEERING & QUALITY

## 31. Engineering principles

- Small and focused changes.
- Clear domain boundaries.
- Composition over inheritance.
- Simplicity over unnecessary abstraction.
- Consistent naming and coding conventions.
- Secure defaults.
- Automated tests for critical flows.
- Database migrations committed to source control.
- Accessible and responsive interfaces.
- Explicit loading, empty and error states.
- Avoid duplicated business logic.
- Avoid speculative features.
- Maintain backwards compatibility where appropriate.
- Preserve user data during migrations.
- Do not silently hide implementation limitations.

Use architecture decision records for significant technical choices.

---

## 32. Test-Driven Development

Test-driven development is mandatory throughout the project.

It is not an optional activity performed after implementation.

Follow the Red–Green–Refactor cycle:

1. Define the expected behavior and acceptance criteria.
2. Write a failing test that describes the expected behavior.
3. Verify that the test fails for the correct reason.
4. Implement the minimum functionality required to pass the test.
5. Refactor while keeping the tests passing.
6. Run relevant regression tests.
7. Verify the complete user-facing behavior.

### Testing principles

- Test behavior and business outcomes rather than implementation details.
- Write regression tests before fixing bugs.
- Never remove, weaken or modify existing tests simply to make changes pass.
- Existing tests represent expected behavior unless requirements have explicitly changed.
- Prefer deterministic tests with isolated test data.
- Avoid excessive mocking of internal application logic.
- Test authorization and security boundaries explicitly.
- Keep the test suite fast, reliable and maintainable.
- Use coverage as an indicator of untested behavior, not as the primary measure of quality.
- Avoid tests that only verify implementation details or trivially reproduce production code.

When requirements change, update the relevant acceptance criteria and tests intentionally.

### Characterization tests

If existing functionality lacks sufficient test coverage, establish characterization tests before making substantial changes.

Refactoring must preserve documented behavior.

### Testing layers

**Unit tests – Vitest**

Cover domain logic, calculations, validation, business rules and state transitions.

**Component tests – React Testing Library**

Cover user interactions, accessibility, validation, loading states, empty states and error handling.

**Integration tests – Vitest, Fastify and PostgreSQL**

Cover API endpoints, database operations, migrations, authorization, transactions and domain interactions.

Use Testcontainers or an equivalent isolated PostgreSQL test environment.

**Contract tests – OpenAPI and runtime schemas**

Verify that frontend and backend API contracts remain compatible.

**End-to-end tests – Playwright**

Cover critical user journeys across the entire application.

**Design system tests – Storybook**

Cover component behavior, interaction states, accessibility and visual regressions.

**Infrastructure tests – AWS CDK assertions**

Verify relevant security, networking, configuration and infrastructure invariants.

### Critical regression scenarios

The following behaviors must have automated regression tests as the relevant features are implemented:

- User A cannot read or modify user B's private data.
- Both household members can access authorized shared resources.
- Changing workspace updates all relevant views.
- Cached data does not leak between users or workspaces.
- Individual and shared annual plans remain independent.
- Different years have independent annual plans.
- Updating a goal correctly updates associated dashboards.
- Completing a milestone updates annual and quarterly progress.
- Historical review snapshots remain unchanged after later updates.
- A user can record a review for a previous quarter.
- Private calendar details never appear in shared views.
- Recurring events behave correctly across time zones and daylight saving time transitions.
- Failed background jobs can be retried without duplicating data.
- External calendar integrations cannot expose unauthorized information.
- Database migrations preserve existing data.

### Continuous integration quality gates

Every pull request must pass the applicable checks:

- Type checking.
- Linting.
- Unit tests.
- Component tests.
- Integration tests.
- Contract validation.
- Relevant end-to-end tests.
- Infrastructure validation.
- Production build.

Critical end-to-end flows must pass before production deployment.

Branch protection must prevent merging changes that fail required checks.

### Instructions for AI-assisted development

Before modifying existing functionality:

1. Inspect the existing implementation.
2. Review the relevant tests.
3. Understand the expected behavior.
4. Identify affected domains and potential regressions.
5. Add or update tests to reflect the intended behavior.
6. Implement using TDD.
7. Execute relevant tests.
8. Report actual results.

Never claim that tests pass unless they have been executed successfully.

If a test or quality check cannot be executed, explicitly explain why.

Do not mark unverified functionality as complete.

---

# PART V – DEVELOPMENT WORKFLOW

## 33. Incremental development strategy

Develop Kompass incrementally through small, independently testable vertical slices.

Maintain a living implementation roadmap in the repository at:

    docs/roadmap.md

The roadmap must be broken down into:

- Phases.
- Epics.
- Features.
- Implementation tasks.
- Acceptance criteria.
- Dependencies.
- Verification status.

Each task should have a clearly defined scope and expected outcome.

Use Markdown checklists to track progress.

Example:

    - [x] Define annual plan domain model
    - [x] Add database migration
    - [x] Test workspace isolation
    - [ ] Implement create annual plan use case
    - [ ] Implement annual plan API
    - [ ] Build annual planning view
    - [ ] Verify end-to-end user journey

A task must not be marked as completed until its implementation has been verified, its acceptance criteria are satisfied and relevant tests pass.

Keep partially implemented or blocked tasks explicitly identified.

Do not mark placeholder implementations as completed.

### Workflow for each task

1. Review the roadmap and relevant architectural decisions.
2. Select the next prioritized task.
3. Define or refine its acceptance criteria.
4. Identify dependencies and potential regressions.
5. Write failing tests.
6. Implement functionality.
7. Refactor where appropriate.
8. Execute quality checks.
9. Verify user-facing behavior.
10. Update documentation and the roadmap.
11. Mark verified checklist items as completed.

Complete one coherent vertical slice before moving on to unrelated functionality.

### Roadmap management

The roadmap is a living document and should evolve as we learn more about the product.

When new requirements are introduced:

- Assess their architectural and product impact.
- Identify affected dependencies.
- Update the roadmap and acceptance criteria.
- Reprioritize upcoming work where appropriate.
- Preserve previously delivered functionality.
- Document significant architectural changes.

Avoid silently expanding the scope of an implementation task.

Retain a clear distinction between:

- Planned.
- In progress.
- Blocked.
- Implemented but unverified.
- Completed and verified.

### Development checkpoints

At the end of each completed feature, provide:

- A summary of the implementation.
- Completed checklist items.
- Test results.
- Known limitations.
- Relevant architectural decisions.
- The next recommended task.

At major milestones, provide a working preview of the application for manual review and feedback.

After each phase, the application should remain functional and usable.

Do not sacrifice previously working functionality to introduce new features.

---

## 34. Initial development roadmap

The following roadmap is the starting point.

Adapt and refine the roadmap based on actual dependencies, feedback and technical discoveries.

Break each item down into smaller implementation tasks with concrete acceptance criteria before implementation.

### Phase 0 – Product and architecture foundation

- [ ] Inspect existing repository and prototype.
- [ ] Document product vision.
- [ ] Define MVP scope.
- [ ] Document information architecture.
- [ ] Define core user journeys.
- [ ] Establish initial domain model.
- [ ] Define database architecture.
- [ ] Design workspace and authorization model.
- [ ] Evaluate AWS infrastructure alternatives and costs.
- [ ] Establish architecture decision records.
- [ ] Define testing strategy.
- [ ] Create AGENTS.md.
- [ ] Create a prioritized implementation roadmap.

**Exit criteria:** A documented product direction, architectural foundation, security model and prioritized implementation plan.

### Phase 1 – Engineering foundation

- [ ] Initialize pnpm workspace monorepo.
- [ ] Configure React and Vite frontend.
- [ ] Configure Fastify backend.
- [ ] Configure strict TypeScript.
- [ ] Configure local PostgreSQL environment.
- [ ] Establish database migrations.
- [ ] Configure Vitest.
- [ ] Configure database integration testing.
- [ ] Configure Playwright.
- [ ] Configure linting and formatting.
- [ ] Establish CI pipelines.
- [ ] Establish infrastructure CDK project.
- [ ] Create local development documentation.
- [ ] Verify the complete local development workflow.

**Exit criteria:** A reliable local development environment with passing automated quality checks.

### Phase 2 – Design system and application shell

- [ ] Establish design tokens.
- [ ] Establish semantic themes.
- [ ] Define typography.
- [ ] Define spacing and layout system.
- [ ] Implement foundational UI components as needed.
- [ ] Configure Storybook.
- [ ] Add component tests.
- [ ] Build responsive application shell.
- [ ] Build navigation.
- [ ] Establish loading, empty and error patterns.
- [ ] Verify accessibility and mobile layouts.

**Exit criteria:** A consistent and reusable visual foundation with a functional application shell.

### Phase 3 – Identity and workspaces

- [ ] Implement authentication.
- [ ] Implement user profiles.
- [ ] Create personal workspaces.
- [ ] Create shared household workspaces.
- [ ] Implement invitations.
- [ ] Implement memberships.
- [ ] Implement workspace switching.
- [ ] Implement authorization policies.
- [ ] Verify database access controls.
- [ ] Test cross-workspace isolation.
- [ ] Build initial workspace-aware dashboard.

**Exit criteria:** Two users can securely manage separate private workspaces and a common shared workspace.

### Phase 4 – Core life planning

- [ ] Implement configurable life areas.
- [ ] Implement personal roles.
- [ ] Implement mission statements.
- [ ] Implement values and principles.
- [ ] Implement personal Life Compass.
- [ ] Implement shared family Life Compass.
- [ ] Implement Life Wheel assessments.
- [ ] Implement interactive Life Wheel visualization.
- [ ] Implement historical assessments.
- [ ] Implement explicit sharing of selected assessments.
- [ ] Integrate relevant information into the dashboard.

**Exit criteria:** Users can define their personal direction and reflect individually or together.

### Phase 5 – Annual planning

- [ ] Implement annual plan domain model.
- [ ] Implement individual and shared annual plans.
- [ ] Implement year selection.
- [ ] Implement annual vision and theme.
- [ ] Implement annual priorities.
- [ ] Implement quarterly plans.
- [ ] Implement foundational goal capabilities required by annual planning.
- [ ] Implement annual milestones.
- [ ] Implement interactive Year Wheel.
- [ ] Implement monthly detail views.
- [ ] Implement annual and quarterly progress calculations.
- [ ] Implement milestone statuses and target dates.
- [ ] Implement guided annual planning.
- [ ] Implement monthly and quarterly reviews.
- [ ] Implement shared review contributions.
- [ ] Implement immutable historical review snapshots.
- [ ] Implement historical progress comparison.
- [ ] Integrate annual progress into the dashboard.
- [ ] Verify complete end-to-end annual planning flows.

**Exit criteria:** Users can create independent and shared annual plans, define their direction, plan milestones and track progress over time.

This is a central product milestone.

### Phase 6 – Goals, projects and everyday planning

- [ ] Expand goal management.
- [ ] Implement goal progress history.
- [ ] Implement projects.
- [ ] Implement task inbox.
- [ ] Implement personal and shared tasks.
- [ ] Implement checklists.
- [ ] Implement recurring tasks.
- [ ] Implement task and goal associations.
- [ ] Implement basic internal calendar.
- [ ] Implement recurring calendar events.
- [ ] Implement weekly planning.
- [ ] Implement weekly priorities.
- [ ] Implement weekly reviews.
- [ ] Implement reminders.
- [ ] Integrate tasks, goals and milestones with the dashboard and calendar.

**Exit criteria:** Long-term ambitions can be translated into practical activities in everyday life.

### Phase 7 – Specialized life areas

- [ ] Implement savings goals.
- [ ] Implement manually entered financial progress.
- [ ] Implement capital projections.
- [ ] Implement vision board.
- [ ] Implement dreams and bucket lists.
- [ ] Implement conversion of dreams into goals.
- [ ] Implement travel planning.
- [ ] Integrate travel plans with calendar and savings goals.
- [ ] Implement habits and routines.
- [ ] Expand journal and reflection functionality.

**Exit criteria:** Users can manage the most relevant specialized life areas without depending on external integrations.

### Phase 8 – Infrastructure and operational maturity

- [ ] Finalize AWS deployment architecture.
- [ ] Review estimated operating costs.
- [ ] Implement secure network and IAM configuration.
- [ ] Define frontend hosting.
- [ ] Define backend compute and container registry.
- [ ] Define database and backups.
- [ ] Define private file storage.
- [ ] Define observability and monitoring.
- [ ] Implement deployment pipeline.
- [ ] Implement recovery and rollback procedures.
- [ ] Verify infrastructure through automated tests.
- [ ] Obtain approval for required infrastructure provisioning.
- [ ] Deploy approved development environment.
- [ ] Conduct security and operational review.
- [ ] Obtain approval for production deployment.

Move infrastructure-related work earlier where required by genuine development dependencies.

**Exit criteria:** A secure and maintainable cloud environment with a documented operating model.

### Phase 9 – External integrations

- [ ] Implement scope-limited ICS subscriptions.
- [ ] Implement integration consent and connection management.
- [ ] Implement Microsoft Outlook integration.
- [ ] Implement Google Calendar integration if relevant.
- [ ] Implement external calendar synchronization.
- [ ] Implement retry and idempotency handling.
- [ ] Implement conflict resolution.
- [ ] Verify calendar privacy boundaries.
- [ ] Implement additional notification channels where useful.

**Exit criteria:** External integrations function reliably without compromising private information or core application behavior.

### Phase 10 – AI and continuous improvement

- [ ] Define AI permissions and consent model.
- [ ] Implement optional AI-assisted reflection.
- [ ] Implement AI-assisted annual planning.
- [ ] Implement AI-assisted weekly planning.
- [ ] Implement AI-generated progress summaries.
- [ ] Evaluate personalized insights.
- [ ] Improve dashboard customization.
- [ ] Evaluate additional mobile capabilities.
- [ ] Iterate based on real user feedback.

**Exit criteria:** AI provides meaningful optional assistance while preserving privacy, autonomy and a fully functional non-AI product.

---

# PART VI – DOCUMENTATION

## 35. Required project documentation

Establish and maintain the following documentation.

    AGENTS.md
    README.md

    docs/
      product-vision.md
      requirements.md
      roadmap.md
      architecture.md
      domain-model.md
      design-system.md
      testing-strategy.md
      security.md
      deployment.md
      adr/
        0001-initial-architecture.md
        ...

### AGENTS.md

Create an AGENTS.md at the repository root that establishes mandatory instructions for all future AI-assisted development tasks.

Include:

- Product vision.
- Architectural principles.
- Technology constraints.
- Prohibited component libraries.
- Design system requirements.
- Mandatory TDD workflow.
- Security requirements.
- Documentation requirements.
- Roadmap management.
- Definition of done.

Every subsequent development task must follow these instructions.

Keep AGENTS.md concise enough to be usable, and reference detailed documentation where appropriate.

### Architecture decision records

Document significant technical decisions including:

- Context.
- Decision.
- Alternatives.
- Tradeoffs.
- Security implications.
- Operational implications.
- Consequences.

Revise or supersede decisions when necessary rather than erasing their history.

### Product documentation

Ensure that the requirements and roadmap reflect the actual product.

Do not allow the implementation and documentation to progressively diverge.

---

## 36. Definition of done

A feature is only considered complete when:

- Acceptance criteria are satisfied.
- Relevant tests were written before implementation.
- All available relevant tests pass.
- Authorization is verified.
- Input validation is implemented.
- Error states are handled.
- Relevant accessibility requirements are satisfied.
- The user-facing flow has been verified.
- Documentation is updated.
- Roadmap items accurately reflect the implementation status.
- No known regressions have been introduced.

A static UI mockup is not a completed feature.

A working API without a usable frontend is not a completed end-to-end feature.

A feature with unverified security boundaries must not be considered production-ready.

---

# PART VII – INITIAL WORKING INSTRUCTIONS

## 37. Start here

Start by inspecting the available repository and the existing interactive prototype.

If no repository exists, initialize an appropriate local project structure.

Do not immediately attempt to build every feature described in this document.

First:

1. Establish the initial AGENTS.md.
2. Create and organize the product