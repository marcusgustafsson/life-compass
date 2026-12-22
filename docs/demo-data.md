# Local demonstration data

Status: implemented and verified locally. This is a fictional local account and group, created through the normal application API in development authentication mode. The subsequent visual slice adds individual progress rings and a milestone timeline on a selected workspace overview, a radial Life Wheel companion, and financial history charts per currency.

Acceptance: populate all implemented product areas with connected examples; use current Stockholm dates; preserve personal/group boundaries; support repeated setup without duplicates or overwriting a completed demo; provide a convenient explicit demo sign-in; keep the script local-only and out of production authentication. No real data, messages, external integrations or database-owner bypass.

## Open the demo

Start the application using the README, with all migrations applied and development authentication enabled. In a separate terminal run:

```sh
pnpm demo:seed
```

The first setup takes about two minutes because it respects the real API rate limit. Keep the application running. Open [the local demo](http://localhost:5173/account?demo=1&returnTo=/overview) and choose **Öppna demokontot**. This explicitly signs in as **Alex Demo**, `alex.demo@kompass.test`, including when another local account is already signed in. No password is used by local development authentication. The shortcut is absent in Cognito mode.

For another local port, set `DEMO_ORIGIN`, for example `DEMO_ORIGIN=http://localhost:5174 pnpm demo:seed`. Only loopback origins are accepted; redirects are disabled and the authentication mode is checked before any write. The tool uses normal authorized API operations and the restricted application database role. It does not create production accounts or require database-owner access.

## Explore connected examples

| Area              | Fictional examples                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Personal compass  | Six life areas, values, a role, mission, vision, principles, boundaries and more/less intentions                                       |
| Life Wheel        | Three dated assessments with different ratings and private reflection text                                                             |
| Annual direction  | Current and next year, quarterly priorities, four milestones per year and a saved current-year review                                  |
| Goals             | Six goals covering qualitative, numeric, financial, milestone and frequency progress, including a completed goal                       |
| Everyday planning | Three projects in different states, inbox/planned/active/completed/paused tasks, a checklist and a reusable template                   |
| Calendar          | Timed and all-day events, two recurring series and dated tasks                                                                         |
| Weekly planning   | Current and previous weeks, priorities, contributions and a saved previous-week reflection                                             |
| Reminders         | One future, private, opt-in reminder per workspace; delivery still requires the separate local worker                                  |
| Finance           | Five active accounts across SEK/EUR, one archived account, three dated balance snapshots, two savings plans and three planned expenses |
| Groups            | **Vardagslaget · Demo**, with Alex and Sam, a pending invitation for Kim and separate shared planning content                          |

Open **Mitt livsuppdrag** in the overview. Choose **Redigera livsuppdrag**, change the title, save and open **Versionshistorik**. The latest title also appears in **Veckoplanering**, **Årshjulet** and **Livshjulet**. Switch to **Vardagslaget · Demo** to see a separate **Vårt livsuppdrag**. Every current member can see the group's earlier versions. Older imported text may lack a date. If an upgrade found competing active missions, use **Visa arkiverade** and **Återställ** to choose one.

Open **Livshjulet** in **Mitt liv**. Under **Visa i diagrammet**, try **Nöjdhet och önskat läge**. The filled bar is the first value, and the marker is the second. A dash means unanswered. Choose one dimension and an older entry in **Jämför med** to compare over time. Select an area to read its notes or use the table to inspect all three ratings. **Redigera som ny version** keeps the original and opens a prefilled copy. The overview of one workspace shows its latest ratings without notes.

A fresh demo includes numeric desired ratings and examples of what is working and what to try next. Existing snapshots retain their earlier content. In an empty workspace, **Använd nio startområden** creates the starter set. To change it later, use **Ordna livsområden** or follow **Anpassa områden i Livskompassen**.

To compare two people in a fresh demo, sign in as Sam Demo (`sam.demo@kompass.test`) in a separate development browser profile. Create three or more personal areas and save a wheel. In each profile open a personal wheel, select **Dela valda delar**, choose the demo group and select ratings for each area. Review the exact preview before confirming. All group members can read the published copy. Setup never automatically republishes a revoked copy.

In **Jämför våra livshjul**, pair corresponding areas using the selectors. Three pairs enable the radar overlay. Try changing **Jämför värde** or switching copies. Under **Partnerns delade livshjul**, a second dated publication from the same person enables historical comparison. **Vårt gemensamma livshjul** opens the group's independent assessment.

Try following a goal into an annual plan, a project and the current week. Change a task, record progress, or compare the saved Life Wheel and financial snapshots. Older snapshots remain unchanged when current content changes. Financial currencies stay separate; the demo does not invent an exchange rate or combined life score.

Use **Visa arbetsyta** above the menu to switch between **Mitt liv**, **Vårt liv · Vardagslaget · Demo** and **Samlad vy**. Try changing workspace from Årshjulet to keep the displayed year, then use Back to return. The group has its own planning data. Its shared reflection **Det jag vill dela med laget** is a read-only copy of two selected personal areas and only their satisfaction ratings and desired direction; private reflection text is excluded.

To inspect the member perspective, use the normal local account form with **Sam Demo**, `sam.demo@kompass.test`, in a separate browser profile. Sam can read the group and the selected shared copy, but cannot read Alex's private workspace. All names, invitations and amounts are fictional. No invitation email is sent.

## Persistence and limits

Dates are relative to the first setup in Europe/Stockholm. Re-running the command preserves a completed demo, including your edits, and does not roll its dates forward. The compass principle **Det här är en demo** marks completed setup; leave it in place. Interrupted setup can resume using existing records. Run one setup at a time for the same database. There is no destructive reset command; ordinary edits are supported.

The data lives in the existing local database and survives an application restart. The script does not read or populate other users' accounts. Dreams/travel and external calendar/AI modules are not fabricated. A trip project illustrates existing planning, not an implemented travel module.

## Verification and next steps

The browser journey checks connected data, exact financial totals, private/group access, selected sharing and preservation of edits on a second setup. It signs in through the explicit demo action and checks populated overview, Life Wheel, annual plan and finance screens at 1280px and 320px with axe. The actual persistent local demo was also visited across thirteen routes. See the implementation log for executed checks.

Explore **Mål i fokus** and **Milstolpar i blickfånget** on a selected workspace overview. Select another annual plan to change the milestone timeline. In the Life Wheel, choose an older assessment under **Jämför med**. Finance shows saved net per currency, with exact values in a disclosure; charts cover only the currently loaded history page. The source values and existing controls remain available. Open **Ekonomi → Sparande och utgifter** for monthly intentions, paused savings and open/completed/overdue expenses. These never update the recorded balances. Re-running setup adds missing planning examples through stable workspace-specific identities; changed or archived examples stay as you left them. Capital scenarios provide the next step from monthly intentions to hypothetical comparisons. Real signup and an AWS test deployment follow the concrete hosting, cost and operational approval gates; development demo authentication must never be enabled there.

## Capital comparison example

Open Ekonomi → Kapitalscenarier, choose **Fyll i fiktivt exempel**, then **Beräkna scenarier**. Compare two nominal rates with the same starting capital and monthly deposit; see purchasing power and the expandable annual table. The example is not seeded as a saved record. Choose **Spara jämförelse**, give it a name and save to keep it in the current workspace. Personal comparisons remain private; saving in the group lets current members read and edit the comparison. **Öppna** restores the saved assumptions and graph; changes require **Beräkna scenarier** and **Uppdatera jämförelse**. **Spara som kopia** creates another comparison in the same workspace. Archive/restore keeps older alternatives available. Unsaved calculations still reset on leaving/reloading, and changing an assumption removes the old result until recalculated. Existing balances and savings plans stay unchanged.

The current persistent local preview on port5174 also includes **Kapitalresa · Demo** in Alex's private workspace and **Gemensam framtid · Demo** in Vardagslaget. These two examples were deliberately created through the save flow, not added by the seed script; a fresh installation can create them with the fictional-example button. Both were opened, updated, archived and restored with existing financial data unchanged. A copy pre-fills the original note and keeps it editable; changing and saving the copy leaves the original intact.

## Use savings plans in a comparison

In **Ekonomi → Kapitalscenarier**, choose **Hämta från sparplaner**. Select a month and one or more eligible plans in the calculator's currency. Review each amount and the proposed total, then choose **Använd månadssparandet**. This replaces the monthly assumption and clears the old graph; choose **Beräkna scenarier** to see the new comparison. If a selected plan changed while you were choosing, review the fresh preview and confirm again.

This copies one month's amount once. It stays constant throughout the calculation even if a plan later ends. The source summary lasts only in the current calculation session; saving keeps the assumptions, not a live link or durable source list. Nothing is written to plans, balances or history. Use the existing save/update action deliberately if you want to keep the comparison. The actual Alex private/group demo flow is verified with before/after equality for plans, accounts, history and saved comparisons.

Capital results now group thousands in the assumption summary, result cards, graph scale and annual table while retaining exact cents. Numeric inputs and saved assumptions keep their canonical values. If a month change fails while selecting savings plans, **Försök igen** repeats the requested month and clears the old selection after successful recovery. Retrying failed verification still preserves eligible selected plans for review.

## Guided compass exercises

Choose **Guidade övningar** in a workspace overview or in **Livskompassen**. The personal and group versions use separate drafts. In a fresh demo, try a suggested value and one custom value, then mark the most important one and describe how to put it into practice. Choose **Spara och pausa**, reload, and resume the second step. Complete the exercise to see it in **Avslutade övningar**. Select individual results to transfer to the compass. A mission replacement requires confirmation.

To try a group discussion, open a completed personal exercise and choose **Dela resultat**. Select the demo group and a value, then preview and confirm. Open the group exercise for values to see the selected name and the discussion prompt. Return to your personal exercise list to revoke. The standard demo seed does not republish exercises or replace local drafts.

### Everyday exercises

Open **Guidade övningar** at the top of **Samlad översikt** or use **Övningar** in the menu. The main shortcut starts in your personal workspace. For a shared exercise choose **Gruppens övningar** on the group card.

1. Open **Tidskollen**. Select a Life Wheel area or type a new one. Enter 2,5 hours now and 4 desired. **Nästa steg** changes steps locally. **Spara och pausa** saves your place. Return to the exercise and check the bars and the original importance for a linked area.
2. In **Energikollen**, choose a walk and describe how it affects your energy. In **En bra vardag**, compare a weekday and a weekend.
3. In **Framtidsbilden**, choose **Om 5 år**, write a short aspiration and finish. In the same workspace open **Nytt mål** and choose **Hämta från framtidsbild** before typing a name. The same choice is available in the annual plan when there is space. Review the text and save the form to keep it.

These steps also work in a fresh demo. The standard seed leaves existing drafts alone. A local demo may already offer **Fortsätt med tidskollen**.

### Group compass conversation

In the combined demo overview, choose **Planera tillsammans** and **Starta kompassamtalet**. If the group already has a mission draft, use **Fortsätt kompassamtalet**. When there are several groups, choose **Gruppens övningar** on the intended group's card. Verify the name next to **Hela gruppen**.

Try a shared wish for more time outside. Pause after giving it a heading. Resume to add one priority, what can wait, who will take the first step and a time to check in. Finish and review the result. Updating the group mission and saving a goal are separate choices. The demo has fictional data and should only be used for testing.

For travel, open `/kompassamtal.html` and choose **Hämta för resan**. Open the downloaded file in a browser with JavaScript enabled. Save answers as a text file before closing or reloading. The sheet does not connect to the demo or import answers.

### Overview checklist

Open **Överblick** and find **Checklista** below the welcome panel. In the combined overview start in **Mitt liv**. Use **Lista för** to select a group. The privacy line shows who can edit the list. A specific workspace overview always uses that workspace.

Enter a task and press Enter. Use the arrow on its row to add a description, dates or priority. Try the demo packing task to check an individual item. Check or uncheck the task title to complete or reopen it. **Visa klara** also reveals older completed tasks. **Hantera uppgifter** opens the full task page for assignments, links, subtasks, checklist structure and paused or archived items.
