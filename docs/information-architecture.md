# Information architecture and core journeys

## Navigation

The authenticated shell uses the existing warm glass palette and the grouping from the [concept reference](prototype-reference.md). The sidebar and mobile menu expose these live destinations.

| Section     | Destinations                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------- |
| Vardag      | Överblick, Veckoplanering, Kalender, Uppgifter, Mat & inköp, Projekt, Påminnelser, Återkommande |
| Riktning    | Livskompassen, Livshjulet, Årshjulet, Mål                                                       |
| Uppföljning | Ekonomi, Reflektioner                                                                           |
| Account     | Profil och inställningar, Grupper och medlemskap                                                |
| Utility     | Start, Anslutning                                                                               |

Årshjulet opens annual planning. Reflektioner opens the selected workspace’s shared reflections. The personal sharing page allows the author to revoke a copy. Drömmar has no implemented destination and stays out of the menu.

The selector is available above the navigation on both desktop and mobile. Mitt liv is personal. Each Vårt liv option includes its group name and disambiguates duplicates. Samlad vy opens /overview with separate authorized cards. Shortcuts in this view explicitly target Mitt liv. Selecting a group makes its workspace the target. A combined view cannot receive writes.

A workspace URL is a request for access. The server verifies membership on every scoped read and write. Switching preserves the module, year, week or valid calendar date and view. Opening a different workspace clears project identity and query filters. A change of scope discards unsaved in-memory edits. The selector and menu never store identity or workspace names on the device.

The account bar identifies the signed-in person and provides logout. Profile settings change the display name for the authenticated actor. Integritet och delning opens personal sharing controls even when arriving from a group. Kompakt meny changes spacing in this browser. The browser stores only the menu density preference for this feature.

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

`/account` offers configured Cognito login/registration or explicitly fictional local accounts. `/groups` lists memberships and creates groups. `/groups/:id` shows the group/member lifecycle; `/join/:token` preserves the invitation across login and requires explicit acceptance. The public shell exposes Konto och grupper alongside Start and Anslutning. After onboarding, the grouped navigation and selector above are available.
