# Information architecture and core journeys

## Navigation

The [phase 1 map](../DEVELOPMENT_PLAN.md#destination-map) keeps all working paths. The main menu and overview tools share the [workspace destinations](../apps/web/src/destinations.ts). The selector remains separate.

| Section        | Live destinations                                                                     |
| -------------- | ------------------------------------------------------------------------------------- |
| Överblick      | One current overview link                                                             |
| Vi tillsammans | Vår relation, Mående & behov, Livskompassen, Livshjulet, Familjen, Övningar           |
| Vår riktning   | Årshjulet, Drömmar & vision, Mål, Ekonomi                                             |
| Vår vardag     | Veckoplanering, Kalender, Projekt, Uppgifter & checklistor, Mat & inköp, Återkommande |
| Reflektion     | Historik, Delade reflektioner                                                         |
| Inställningar  | Min profil, Hushåll och grupper, Påminnelser                                          |
| Utility links  | Start, Anslutning                                                                     |

[Familjen](adr/0040-family-activities.md) opens a group choice or the selected group's family page. Its private shortcut opens the personal parenting exercise. The group page connects shared direction, parenting values, calendar activities, memories and projects. The annual plan reads the same calendar dates. Opening a year from an activity selects the corresponding month when a plan exists.

Årshjulet opens annual planning. Delade reflektioner opens the selected workspace’s shared reflections. The personal sharing page allows the author to revoke a copy. The Reflektion guide explains where to review a week or a longer period. [Drömmar & vision](adr/0043-direction-and-chores.md) opens `/workspaces/:id/dreams`. Historik opens `/workspaces/:id/history/:year` using the selected annual year if present. Weekly and annual editors retain their respective review forms. The overview and sidebar share these destinations. External integrations remain deferred.

**Share a recurring chore** — Choose the household, then Kalender → Ny återkommande syssla. Review the responsible person, interval and generated dates. The day, week and month views use the same individually checkable tasks. Open the title for tasks or Till serien for future changes.

The selector is available above the navigation on both desktop and mobile. Mitt liv is personal. Each Vårt liv option includes its group name and disambiguates duplicates. Samlad vy opens /overview with a combined agenda and separate authorized cards. Navigation shortcuts in this view target Mitt liv. The combined agenda labels each source and opens the corresponding workspace's calendar. Its calendar directory offers a choice of workspaces. Selecting a group makes its workspace the target. A combined view cannot receive writes.

A workspace URL is a request for access. The server verifies membership on every scoped read and write. Switching preserves the module, year, week or valid calendar date and view. Opening a different workspace clears project identity and query filters. A change of scope discards unsaved in-memory edits. The selector and menu never store identity or workspace names on the device.

The account bar identifies the signed-in person and provides logout. Profile settings change the display name for the authenticated actor. Integritet och delning opens personal sharing controls even when arriving from a group. Kompakt meny changes spacing in this browser. The browser stores only the menu density preference for this feature.

## Journeys

**Talk about the relationship** — Open Vår relation via `/workspaces/:id/relationship` or the Relationshjulet card in Övningar. In Mitt liv the private editor offers eight optional dimensions. In Vårt liv the editor contains only independent group answers. Use Visa delade perspektiv to reveal incoming disclosures on the selected group page or withdraw a sent disclosure in the personal page. The remaining five new reflections use the same flow under Övningar. See [the audience decision](adr/0039-relationship-reflections.md).

**Make a check-in** — From the combined or personal overview, choose Gör en check-in. The personal route is `/workspaces/:id/check-ins?new=1`. The user chooses mood, optional energy, needs, an optional private note and a sharing decision. Min historik is the only editing surface. Earlier entries can be changed or deleted. Min utveckling displays the last 30 entries in chronological order. Changing workspace drops the creation flag and the private draft.

**Read a directed share** — In the combined overview, a signed-in person sees incoming check-ins next to their own latest entry. Mitt liv shows only their own. A group's Mående & behov route, its overview and the first weekly step ask the current viewer to reveal the directed perspectives. A link goes back to Mitt liv for personal entries. No group member gains access through the weekly plan. See [the visibility decision](adr/0037-directed-check-ins.md).

**Start a conversation** — [The first question](adr/0036-conversation-first-overview.md) changes with the audience. A solo user can reflect privately. Samlad vy offers private exercises first and distinguishes the named group action. With several groups, choose one before opening its weekly guide. Inside a group, the question leads to group exercises or Vår veckostund. Each path lets the person leave before writing. Mission statements and priority titles identify the workspace they came from. The priority link opens the same week in that workspace.

**Capture on the overview** — Open **Skapa nytt** to reach personal check-in, task capture, event, priority, dinner, grocery and reflection. The [destination rules](adr/0042-everyday-shortcuts.md) preserve actor and workspace scope. In the project detail, the goal opens its task list. Use **Visa projektets uppgifter → Ny uppgift** to review the suggested goal and choose a planning date.

**Check the schedule** — Överblick → Kommande → Dag or Vecka. The Planerade aktiviteter shortcut opens the week without leaving the overview. Choose a date to return to a single day, expand the open tasks for that date, or follow an event or task to the source calendar. Öppna kalender carries the selected date and mode into the full calendar.

**Plan the week together** — The selected group overview shows the current [weekly conversation](adr/0041-weekly-agreements.md) stage. Veckoplanering owns one guided position per group and Monday. Incheckning, Kalender, Prioriteringar, Ansvar, Middagar, Inköp and Vår plan use the same underlying records as their dedicated pages. The previous week's confirmed plan is available in the first step. Confirmed versions for this week sit next to the resume action. A personal week retains its independent planning and review flow.

**Learn how the parts connect** — Open Så fungerar Samtid on the welcome screen or the overview. Din arbetsyta explains visibility. Vi tillsammans introduces reflection. Vår riktning turns an interest into a goal. Vår vardag gives it a place in the week. Reflektion explains follow-up and shared copies. Inställningar explains membership and personal controls. Category help starts at that category. Expand a destination in the chapter for a first step and practical advice. Five category question marks open matching chapters. Detailed information stays on each page. All primary destinations and both account pages have an information button beside the page heading. Each authenticated topic with page help offers a short tip and a more detailed first step. The walkthrough can be closed at any time. On [six planning pages](demo-data.md#explore-the-guided-introduction) the first step can move focus directly to a control without leaving the current workspace.

**Get useful quickly:** create account → personal workspace → optional group invitation → optional suggested areas → first direction or goal. Nonessential reflection can be skipped and resumed. Existing content survives interrupted onboarding.

**Plan privately and together:** select personal workspace → set direction → choose year → save personal theme/priorities. Switch to a group workspace and author a separate plan. Nothing is copied implicitly.

**Reflect before sharing** — Save a personal Life Wheel, compare earlier versions and select a group. Choose one member or the whole group. Select each field, inspect the preview and confirm. Manage either audience in personal Delade reflektioner. The group list contains only whole-group publications. Within Partnerns delade livshjul or Jämför våra livshjul, use Mellan två personer to open [directed copies](adr/0038-directed-life-wheels.md). Choosing a person for comparison never narrows an earlier group publication.

**Recall what matters** — Expand Värderingar, roller och principer beside the relevant mission in the overview, year or week. Read active titles from that workspace's Livskompassen. Edit at the source through the mission link. This action never changes a saved plan or review.

**Turn direction into annual plans:** year overview → quarterly priority → create milestone with target date and definition of success → link an authorized goal → month/timeline/wheel views show the same data. The calendar remains a separate capability.

**Review the past:** choose Q1 and year → review date may be April → inspect goal/milestone state captured at recording → write reflection/next decisions → submit atomically. Subsequent plan edits do not change this snapshot. Corrections create a new revision with provenance.

**Change context safely:** cancel previous requests and hide previous results immediately → load the newly authorized context → show loading/empty/error without retaining another workspace's data. Expired membership clears inaccessible content and offers an authorized workspace.

## Feedback and accessibility

Every save announces success or recoverable failure; retain unsaved input on transient failure. Validation messages link to fields. Warn about unsaved edits before switching context. Charts have text/table equivalents and never rely on color alone. Design keyboard interactions and focus restoration with each feature.

## Current account/group routes

`/account` offers configured Cognito login/registration or explicitly fictional local accounts. `/groups` lists memberships and creates groups. `/groups/:id` shows the group/member lifecycle; `/join/:token` preserves the invitation across login and requires explicit acceptance. The public shell exposes Konto och grupper alongside Start and Anslutning. After onboarding, the grouped navigation and selector above are available.

## Shared handoffs

**Vårt liv → Kalender → Vecka** owns **Lämning och hämtning**. Open the selected week or expand to four weeks. Day and month entries link to the relevant week. The shared weekly plan and its guided calendar step show the same schedule with a route back to the editor. Personal workspaces omit the section.
