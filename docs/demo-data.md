# Local demonstration data

Status: implemented and verified locally. This is a fictional local account and group, created through the normal application API in development authentication mode. The subsequent visual slice adds individual progress rings and a milestone timeline on a selected workspace overview, a radial Life Wheel companion, and financial history charts per currency.

Acceptance: populate all implemented product areas with connected examples; use current Stockholm dates; preserve personal/group boundaries; support repeated setup without duplicates or overwriting a completed demo; provide a convenient explicit demo sign-in; keep the script local-only and out of production authentication. No real data, messages, external integrations or database-owner bypass.

## Open the demo

Start the application using the README, with all migrations applied and development authentication enabled. In a separate terminal run:

```sh
pnpm demo:seed
```

The first setup takes about two minutes because it respects the real API rate limit. Keep the application running. Open [the local demo](http://localhost:5173/account?demo=1&returnTo=/overview) and choose **Öppna demokontot**. This explicitly signs in as **Alex Demo**, `alex.demo@kompass.test`, including when another local account is already signed in. No password is used by local development authentication. The shortcut is absent in Cognito mode.

In development the account page switches between `localhost` and `127.0.0.1` when the other hostname exactly matches the API's configured `PUBLIC_ORIGIN` on the same protocol and port. The account page loads a fresh session there before showing the sign-in button. A rejected demo sign-in (403) displays a message and waits for another click. If you change ports, match the web address to `PUBLIC_ORIGIN` and restart the API.

For another local port, set `DEMO_ORIGIN`, for example `DEMO_ORIGIN=http://localhost:5174 pnpm demo:seed`. Only loopback origins are accepted; redirects are disabled and the authentication mode is checked before any write. The tool uses normal authorized API operations and the restricted application database role. It does not create production accounts or require database-owner access.

## Try the phase 1 overview

1. Open **Samlad vy** at phone width. Read the opening question. Before tapping **Guidade övningar**, identify who will see an answer. Verify the privacy message and return using browser Back.
2. Choose **Planera tillsammans**. Check the named audience before entering anything. Return without starting an exercise. In a multi-group account, use **Välj grupp för samtalet** to choose a group explicitly.
3. Find each mission and the sources under **Veckans prioriteringar**. Open a source and return to check the week. Under **Kommande**, find today and switch to **Vecka**.
4. Choose **Skapa nytt → Ny uppgift**. Identify the destination and who can see it before saving. In a disposable account, save a personal task, then switch to the group and verify that the task is absent.
5. In the group, open **Vår veckostund**. Starting the guided conversation requires a separate action.

For a participant review, record which audience the person expected at steps 1, 2 and 4 and whether they could find the same week again. Avoid recording their answers to exercises.

## Try the phase 2 check-in

Use fictional responses in the local demo. The shortcut signs you in as the same Alex account as every other person using this local demo.

1. Choose **Gör en check-in** in Samlad vy. Choose a mood and leave energy, needs and text unanswered. Confirm **Behåll för mig själv** is selected and save. Time the flow on your phone.
2. Open **Min historik**. Edit an earlier day, add a need and a fictional note, then check **Min utveckling**. Open the private note within its entry.
3. Choose **Dela** on one entry. Select Sam in the demo group and inspect the preview. It contains the date, mood, needs and energy if provided. The note stays private. Cancel to leave the demo unchanged or confirm to try revocation.
4. Switch to the group. In **Mående & behov**, explicitly reveal the shared entries. The same disclosure appears at the start of **Vår veckostund**. Be aware of anyone else viewing the screen.
5. In Mitt liv, revoke the share or edit the answer. Return to the group and reveal again. An older still-shared entry can become visible. Delete the test record when finished.

For an independent recipient, use two separate browser profiles with fictional accounts in one group. Test a third account in that group. Record the participant's understanding of the audience and the time taken, never their responses.

## Try the phase 3 Life Wheel

Use fictional entries and remember anyone signing into the same local demo account sees its personal workspace.

1. In the overview, expand **Värderingar, roller och principer** below **Mitt livsuppdrag**. Compare the titles with **Vårt livsuppdrag**, then look at the same workspace in the week and year.
2. Open **Mitt liv → Livshjulet**. Review a saved assessment and an earlier version. In **Dela valda delar**, choose the demo group. Under **Vem får läsa?** choose **Bara Sam Demo**. Select one area and satisfaction alone. Verify that only the chosen rating, area title and publication details appear in the preview. Cancel to leave the demo unchanged.
3. For an actual comparison, confirm. Use a second browser profile for Sam and share a rating back to Alex. In **Jämför våra livshjul** choose **Mellan två personer**. Pair the two areas deliberately. Check a value that was omitted. View earlier copies through **Partnerns delade livshjul**. The group's own wheel remains independent.
4. In **Mitt liv → Delade reflektioner** revoke the copy. In the other profile choose **Uppdatera delningar**. Confirm that the comparison disappears and that both original assessments remain. Repeat for the other copy. Never use real personal information.

## Try the phase 4 relationship flow

Use only fictional answers. The Alex demo shortcut signs into the same local account for everyone. Use two separate browser profiles with Alex and Sam in Vardagslaget to evaluate the exchange.

1. Choose **Vi tillsammans → Vår relation** in **Mitt liv**. Open the help beside the heading. Try **Nästa fråga** or open the calendar. No record is created.
2. Start **Relationshjulet**. Rate communication and add words. Leave another dimension blank. Choose **Spara och pausa**, reload, resume and finish. Compare the wheel to its text table.
3. Choose **Dela valda svar**, the demo group and Sam. Select only the communication rating. Check the preview and confirm. In Sam's private workspace repeat for Alex with a different rating.
4. In the group, choose **Visa delade perspektiv** when the screen is private. Check which values appear. A third member should see neither exchange. **Starta gemensam reflektion** opens separate group answers. Everyone in the group can read the group draft and history.
5. Write an agreed next step and acknowledge the group before completing. Try **Planera nästa steg** and choose a goal, inbox task or weekly priority. Only the confirmed title goes to the same workspace.
6. In Sam's personal **Vår relation**, open **Visa delade perspektiv** and revoke the share. Refresh Alex's comparison. The shared decision and planned item remain. Revoke the other copy as well.
7. Under **Övningar → Samtal och reflektion** try needs, parenting, mental load, more/less or annual reflection. These share the same pause, history and optional one-person sharing flow. Review their direct disclosures on the exercises page.

## Try the phase 5 family flow

Use only fictional content. All current members, including people who join later, can see and edit group activities and their memories. The demo shortcut shares the same fictional account between testers.

1. Choose **Vi tillsammans → Familjen** in **Mitt liv**. Open the help by the title. Try **Reflektera på egen hand** or select **Vardagslaget · Demo**. Private answers stay in the personal workspace.
2. Compare **Vår familjevision** with the group’s **Livskompassen**. Add a thought if you wish. Open **Reflektera om vårt föräldraskap**. In a disposable group, finish the shared exercise and return to Familjen to check the values answer. The group exercise keeps its full history.
3. Look for **Ledig dag tillsammans**. In the local review database this existing event is linked to **Planera naturhelgen**. On fresh installations choose **Hämta från kalendern**, select its date and link the existing day once. Alternatively use **Planera en aktivitet** to record a fictional holiday spanning New Year.
4. Open the calendar and year from the activity. Select a marked month and check the title. Move the event in the calendar and revisit Familjen. Check that the date follows and there is only one event.
5. On your own test activity add a fictional memory. Refresh as a second member. Check that the memory appears only in Familjen. Save a blank memory to clear it. **Ta bort från Familjen** requires confirmation and leaves the calendar and project intact. Check **Arkiverat i kalendern** for links to archived events.

Ask participants who they expect to see an entry, where they would change a date, and what they think removing a link does. Avoid recording their answers to personal questions.

## Try the phase 6 weekly conversation

Use fictional entries only. The local review instance on port 5183 has a draft for Vardagslaget · Demo for the week of 21 December 2026. It includes a Friday recipe, Saturday leftovers and recipe-derived groceries. The ordinary seed script stays unchanged. Use separate browser profiles with Alex and Sam to try the shared flow.

1. Choose **Vårt liv → Vardagslaget · Demo → Vår veckostund**. Choose **Fortsätt veckostunden** or start a new one. Check the week and audience. The group overview shows the stage without printing draft answers.
2. In **Incheckning**, open **Visa delade check-ins** only when the screen is private. Talk about last week and what you appreciate. Write only an agreed thought under **Det vi behöver den här veckan**. Wait for **Sparat för gruppen**, pause, and resume on a second device.
3. Check **Kalender** and agree on time together. The text is a shared intention. Schedule a real appointment via the calendar link. In **Prioriteringar**, open the annual direction, add something to anticipate or leave out, and save any priority changes in the plan editor.
4. In **Ansvar** check linked projects and save an assignment. A change affects the existing task. With both profiles open, edit a shared note in one, then the other. Compare the conflict and decide whose wording to use.
5. In **Middagar** change a dinner's portions or copy a dinner from last week into a free day. In **Inköp**, check the amount, mark an item at home and add a manual item. Assign a shopper and choose a date. Try the Sunday before the selected Monday.
6. In **Vår plan**, inspect exactly what will enter history. Change a grocery from another profile. The earlier preview must require a fresh review. In a disposable group choose **Bekräfta veckoplanen** and **Avsluta veckostunden**. Any group member can confirm. No second signature is required.
7. Change a meal and revisit **Bekräftade veckoplaner**. The confirmed version keeps the old detail. Open the following week's first step and expand **Förra veckans plan**.

Keep this page open while shared text is waiting to save. Resource editors have explicit save actions. For participant review ask what everyone can see, when a draft is safe to leave and how to change the live plan after confirmation.

## Try the phase 7 everyday flow

Use [the running local demo](http://127.0.0.1:5183/account?demo=1&returnTo=/overview) with fictional information. The local Vardagslaget · Demo project **Planera naturhelgen** has an example purpose, next step, packing note and travel decision. These details were added through the normal editor only in this local demo.

1. Open **Samlad vy → Skapa nytt**. Try **Ny prioritering**, choose the group, check its existing priorities and add one. To try a conflict, edit that week's plan in another browser profile before saving. Use **Hämta senaste version** and check both the typed title and the updated list.
2. Choose **Ny kalenderhändelse** and a workspace. Move the first day and check that a one-day event stays one day. For a trip, choose a later last day. Save and find it on the corresponding day in the calendar.
3. Choose **Lägg till inköp** in Mitt liv. Enter a fictional item, save it and switch **Arbetsyta för mat** to the group. The private item stays private. Try **Planera dagens middag** for the group and change the recipe portions. Inspect the shopping list and the existing shopper assignment if present.
4. **Ny uppgift** focuses the overview checklist. Check the destination beside the input before submitting. **Check-in · Mitt liv** opens the personal flow regardless of the overview scope. Cancel to leave it untouched.
5. Under **Vårt liv → Projekt**, open **Planera naturhelgen**. Inspect the decision and note, then use **Visa projektets uppgifter → Ny uppgift**. Check the suggested goal, select a planned date and save. Find the same task in the goal's task list and that week's plan. A change to this task is visible in each view.

Try switching between personal and shared workspaces on mobile. Check whether the audience is clear before typing. Save edits before switching views.

## Explore the guided introduction

Open the information button next to **Uppgifter** and choose **Visa första steget**. Focus moves to the capture field and any draft remains in place. In **Kalender** the shortcut highlights **Ny händelse**. In **Veckoplanering** it highlights the button for creating or editing the plan. **Övningar** highlights **Tidskollen**, **Årshjulet** highlights year selection and **Livshjulet** highlights **Ny reflektion** or area setup if no active areas exist. The shortcut leaves the action to the user.

Open **Så fungerar Samtid** above Alex's overview. Follow the outing from a private idea to a planned activity. On the last step turn on **Visa korta sidtips**, then choose **Klar**. Visit **Livskompassen**, **Livshjulet**, **Veckoplanering** and **Kalender**. Choose **Läs mer** for the first action and a practical tip. Switch to the demo group on **Livshjulet** to compare the audience explanations.

For a shortcut, open **Meny** on mobile and choose the question mark next to a category. In **Vår riktning**, expand **Årshjulet** to see how to get started with a theme and milestone. Press Escape or close the dialog to return to the menu. Open **Kalender** and use the information icon beside the page heading to read about scheduling. **Dölj sidtips** turns off short explanations. The information panel can turn them back on. Reloading clears the choice. A new fictional account also sees the optional introduction during setup.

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

To compare two people in a fresh demo, sign in as Sam Demo (`sam.demo@kompass.test`) in a separate development browser profile. Create three or more personal areas and save a wheel. In each profile open a personal wheel, select **Dela valda delar**, choose the demo group, select **Hela gruppen** for a group-wide comparison and choose ratings for each area. Review the exact preview before confirming. All group members can read the published copy. Setup never automatically republishes a revoked copy.

In **Jämför våra livshjul**, pair corresponding areas using the selectors. Three pairs enable the radar overlay. Try changing **Jämför värde** or switching copies. Under **Partnerns delade livshjul**, a second dated publication from the same person enables historical comparison. **Vårt gemensamma livshjul** opens the group's independent assessment.

Try following a goal into an annual plan, a project and the current week. Change a task, record progress, or compare the saved Life Wheel and financial snapshots. Older snapshots remain unchanged when current content changes. Financial currencies stay separate; the demo does not invent an exchange rate or combined life score.

Use **Visa arbetsyta** above the menu to switch between **Mitt liv**, **Vårt liv · Vardagslaget · Demo** and **Samlad vy**. Try changing workspace from Årshjulet to keep the displayed year, then use Back to return. The group has its own planning data. Its shared reflection **Det jag vill dela med laget** is a read-only copy of two selected personal areas and only their satisfaction ratings and desired direction; private reflection text is excluded.

To inspect the member perspective, use the normal local account form with **Sam Demo**, `sam.demo@kompass.test`, in a separate browser profile. Sam can read the group and the selected shared copy, but cannot read Alex's private workspace. All names, invitations and amounts are fictional. No invitation email is sent.

## Persistence and limits

Dates are relative to the first setup in Europe/Stockholm. Re-running preserves existing dates and edits. It can fill a missing current week and add missing overview examples. The five additional tasks are matched by title or description across the workspace. The four events are matched by title or description in the current week. Changing both fields, or moving an event out of the week, can cause a new example to be added. Existing tasks do not roll forward each day. The compass principle **Det här är en demo** marks completed setup; leave it in place. Interrupted setup can resume using existing records. Run one setup at a time for the same database. There is no destructive reset command; ordinary edits are supported.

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

In the combined demo overview, choose **Planera tillsammans** and **Starta framtidssamtalet**. If the group already has a mission draft, use **Fortsätt framtidssamtalet**. When there are several groups, choose **Gruppens övningar** on the intended group's card. Verify the name next to **Hela gruppen**.

Try a shared wish for more time outside. Pause after giving it a heading. Resume to add one priority, what can wait, who will take the first step and a time to check in. Finish and review the result. Updating the group mission and saving a goal are separate choices. The demo has fictional data and should only be used for testing.

For travel, open `/kompassamtal.html` and choose **Hämta för resan**. Open the downloaded file in a browser with JavaScript enabled. Save answers as a text file before closing or reloading. The sheet does not connect to the demo or import answers.

### Weekly overview and checklist

Open **Överblick** in **Samlad vy**. Check **Veckans riktning** and **Veckans överblick**. Select **Visa mål** to see how active goals are distributed across workspaces. In **Kommande**, change the day and follow an activity to its calendar. The examples include **Lunchpromenad** in the personal workspace and **Middag och spelkväll** in the group.

Use **Planerade aktiviteter** to jump to **Vecka**. This shows Monday through Sunday, with the current date marked **Idag**. Expand a task count to see what is left. Checking off a task reduces that day's open count. Select a date heading to switch to **Dag**. **Öppna kalender** opens the selected day or week in a specific workspace. In the combined view it first offers a workspace choice. Look for Alex's **Söndagsstund för planering** and the group's **Planera nästa vecka ihop** on a fresh setup. Previously completed demos retain existing appointments.

On the day you add the examples, find **Boka en ledig kväll** and **Förbered utflykten** under **Att göra idag**. Toggle a checkbox and watch the week's progress. Choose **Ny uppgift** and check **Spara i** before adding an item for today. **Hela listan** switches to the regular checklist. If today has no planned tasks this list opens automatically. Use **Lista för** to switch the full list between workspaces. A specific workspace overview always uses that workspace.

Enter a task and press Enter. Use the arrow on its row to add a description, dates or priority. Try the demo packing task to check an individual item. Check or uncheck the task title to complete or reopen it. **Visa klara** also reveals older completed tasks. **Hantera uppgifter** opens the full task page for assignments, links, subtasks, checklist structure and paused or archived items.

## Try the phase 8 direction and chore flows

The current local Vardagslaget · Demo database has an extra dream, **En sommar på en skärgårdsö**, and four Friday occurrences of **Dammsuga vardagsrummet** assigned to Alex Demo from 25 December 2026 through 15 January 2027. These examples were entered through the application. The generic seed script does not add them.

1. Choose **Vårt liv** and **Kalender**. Open 25 December in the day view. Check one chore and verify that the following Friday is still open. Reopen the first one. Compare with Sam Demo in another profile after refreshing. Switch to **Mitt liv** and verify that the group task is absent.
2. Select **Ny återkommande syssla**. Try **Diska** daily, or **Klippa gräset** every other week. Choose an owner and an end date. Inspect the preview. Save only if you want to add the dates. **Till serien** lets you change future occasions.
3. In **Drömmar & vision**, save an undated dream. Link an existing savings plan or confirm a new goal. In **Årshjulet**, select a year and edit the plan. **Hämta inspiration** can append a family vision or small wheel action to a quarter. Try a new milestone from a dream and check the suggested goal before saving.
4. Save a quarterly review, edit the plan and open **Reflektion → Historik**. Select two saved records, compare their original priorities and change the filter. Review the same year in a different workspace.

## Try shared handoffs

The local **Vardagslaget · Demo** household has a fictional schedule for 21 December 2026 through 17 January 2027. These examples were added through the API on this machine. A newly seeded group starts with an empty schedule.

1. Select **Vårt liv → Kalender → Vecka**. Choose 21 December 2026 and press **Visa fyra veckor**. Compare Monday mornings with afternoons across the year boundary.
2. Open **Ändra vecka** for a week. Choose an adult for **Lämning**, optionally enter a time, and select someone else for **Hämtning**. Compare **Ej bestämt** and **Behövs inte**. Choose **Spara schema**.
3. Open the following week, make one choice and try **Fyll tomma rutor från förra veckan**. Check that the choice stays intact. Use **Avbryt** to discard the draft.
4. Refresh **Veckoplanering** as the second member. Compare the saved assignments with the day view. Switch to **Mitt liv** to verify the household plan is absent.

## Try household responsibilities

Open [Prova Ansvarsområden](http://127.0.0.1:4179/ansvar.html) from the [local beta](http://127.0.0.1:4179/beta) or open `/ansvar.html` on the web dev server. The two personas share one tab. Use fictional answers only. Reload or choose **Börja om** to reset.

1. Search for **Matinköp**. Keep Alexandra as owner and planner and change who shops. In **Balans**, open a graph segment or its named button to see exactly what changed. Compare weekly minutes with area counts.
2. Add a mental-only responsibility with **Dela upp ansvaret** and **Ej relevant** under **Utförande**. Filter by **Utan ägare**. Start **Gå igenom tillsammans**, try a first allocation or revisit an existing one, pause, resume and compare the proposal before confirming.
3. In **Veckoreflektion**, give mental load a 4 or 5. Share just that rating, add a private test note and save. Switch **Visa som** to Marcus. In **Veckoplanering** check that only the shared information appears. Switch back, withdraw sharing and check again.
4. In **Vår riktning**, pick a goal or time together and schedule a small step. Edit the person for one occurrence in **Veckoplanering** and check that the standing agreement is unchanged.

Weeks 47–49 are frozen examples. Week 50 is editable and the calendar covers 14–20 December 2026. No demo changes reach a signed-in workspace. See [ADR 0049](adr/0049-household-responsibility-prototype.md).

## Try the signed-in household

From the [beta](http://127.0.0.1:4179/beta) choose the **Ansvarsområden** button for Alex. Use a separate browser profile for Sam. In the regular app select a group and open **Vår vardag → Ansvarsområden**. Assign an area, pause a review and resume from the second account. Verify a shared field in the same week's plan and withdraw it as the author. A calendar booking is a real workspace event. Only use fictional information in the local beta. The separate standalone link still resets on reload.
