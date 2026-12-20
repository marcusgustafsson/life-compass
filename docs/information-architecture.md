# Information architecture and core journeys

## Navigation

| Swedish label             | Purpose                                                      | First available |
| ------------------------- | ------------------------------------------------------------ | --------------- |
| Översikt                  | Direction, next priorities, upcoming milestones, last review | 3               |
| Livskompass               | Mission, values, roles, configurable life areas              | 4               |
| Livshjul                  | Reflection, assessment and history                           | 4               |
| Årsplan                   | Overview / Årshjul / Uppföljning, with explicit year         | 5               |
| Mål                       | Goals, motivation and progress history                       | 5               |
| Veckoplan                 | Priorities, time and review                                  | 6               |
| Uppgifter / Kalender      | Capture and practical planning                               | 6               |
| Drömmar / Ekonomi / Resor | Specialized planning                                         | 7               |
| Inställningar             | Account, workspaces, members, privacy                        | 3               |

Only show implemented destinations. Prefer contextual links over a sidebar full of future modules. Mobile uses a compact navigation menu with visible selected context.

The implemented `/overview` selector offers Mitt liv, each authorized group, and Samlad översikt. `/overview/:workspaceId` preserves context through history, refresh and sign-in. The combined view labels separate workspace cards with role/member count; selected views link to real account or membership management. Planning widgets and content editing remain future work; those mutations must always target one explicit workspace. URL selection is never proof of access.

## Journeys

**Get useful quickly:** create account → personal workspace → optional group invitation → optional suggested areas → first direction or goal. Nonessential reflection can be skipped and resumed. Existing content survives interrupted onboarding.

**Plan privately and together:** select personal workspace → set direction → choose year → save personal theme/priorities. Switch to a group workspace and author a separate plan. Nothing is copied implicitly.

**Reflect before sharing:** create private assessment → save snapshot → compare earlier assessment → choose selected fields → preview destination/content → confirm a shared copy. Explain that people who have already read a shared copy cannot be made to forget it.

**Turn direction into annual plans:** year overview → quarterly priority → create milestone with target date and definition of success → link an authorized goal → month/timeline/wheel views show the same data. The calendar remains a separate capability.

**Review the past:** choose Q1 and year → review date may be April → inspect goal/milestone state captured at recording → write reflection/next decisions → submit atomically. Subsequent plan edits do not change this snapshot. Corrections create a new revision with provenance.

**Change context safely:** cancel previous requests and hide previous results immediately → load the newly authorized context → show loading/empty/error without retaining another workspace's data. Expired membership clears inaccessible content and offers an authorized workspace.

## Feedback and accessibility

Every save announces success or recoverable failure; retain unsaved input on transient failure. Validation messages link to fields. Warn about unsaved edits before switching context. Charts have text/table equivalents and never rely on color alone. Design keyboard interactions and focus restoration with each feature.

## Current account/group routes

`/account` offers configured Cognito login/registration or explicitly fictional local accounts. `/groups` lists memberships and creates groups. `/groups/:id` shows the group/member lifecycle; `/join/:token` preserves the invitation across login and requires explicit acceptance. The shell exposes Konto och grupper alongside Start/Anslutning. Planning navigation and the workspace selector above remain future features.
