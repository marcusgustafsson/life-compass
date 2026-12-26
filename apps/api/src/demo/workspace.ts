import { randomUUID } from 'node:crypto';
import {
  compassSchema,
  compassItem,
  assessmentsSchema,
  assessmentSchema,
  type CompassItem,
} from '../../../../packages/contracts/src/planning';
import {
  annualRead,
  annualPlan,
  goalsSchema,
  goalSchema,
  milestonesRead,
  milestoneSchema,
  reviewsRead,
  reviewSchema,
  contributionSchema,
  type GoalInput,
  type Goal,
} from '../../../../packages/contracts/src/annual';
import {
  projectsRead,
  projectSchema,
  tasksRead,
  taskSchema,
  templatesRead,
  templateSchema,
  planningSettings,
  type TaskInput,
} from '../../../../packages/contracts/src/everyday';
import {
  calendarView,
  eventSchema,
} from '../../../../packages/contracts/src/calendar';
import {
  recurrenceList,
  recurrencePreview,
  seriesSchema,
  type RecurrenceInput,
} from '../../../../packages/contracts/src/recurrence';
import {
  weeklyContext,
  weeklyView,
  weeklyPlanSchema,
  weeklyContributionSchema,
  weeklyReviewPreview,
  weeklyReviewList,
  weeklyReviewSchema,
} from '../../../../packages/contracts/src/weekly';
import {
  reminderView,
  reminderPreference,
  reminderSchema,
} from '../../../../packages/contracts/src/reminders';
import { DemoClient } from './client';
import { seedFinance } from './finance';
import { shift } from './dates';
async function ensure<T extends { title: string }>(
  rows: T[],
  title: string,
  create: () => Promise<T>,
) {
  const existing = rows.find((row) => row.title === title);
  if (existing) return existing;
  const value = await create();
  rows.push(value);
  return value;
}
export async function seedWorkspace(
  client: DemoClient,
  id: string,
  shared: boolean,
) {
  const root = '/api/workspaces/' + id;
  await client.post(
    root + '/planning-settings',
    { timeZone: 'Europe/Stockholm' },
    planningSettings,
  );
  const context = await client.get(root + '/weekly/context', weeklyContext),
    today = context.asOf,
    week = context.currentWeek,
    year = Number(today.slice(0, 4));
  const items = (await client.get(root + '/compass', compassSchema)).items;
  const item = (
    kind: CompassItem['kind'],
    title: string,
    description: string,
  ) =>
    ensure(items, title, () =>
      client.post(
        root + '/compass',
        {
          kind,
          title,
          description,
          desired: 'Mer utrymme för det som är viktigt.',
          principles: 'Små steg som fungerar i vardagen.',
        },
        compassItem,
      ),
    );
  const areas: CompassItem[] = [];
  for (const [title, description] of [
    ['Hälsa och energi', 'Rörelse som ger energi, god sömn och återhämtning.'],
    ['Relationer', 'Tid för varandra, familjen och vänner.'],
    ['Arbete och lärande', 'Meningsfullt arbete och plats för nyfikenhet.'],
    ['Hem och vardag', 'En enklare vardag med mindre friktion.'],
    ['Ekonomi', 'Trygghet och frihet att välja. Alla belopp är fiktiva.'],
    ['Återhämtning', 'Ledig tid utan krav på prestation.'],
  ])
    areas.push(await item('area', title!, description!));
  const role = await item(
    'role',
    shared ? 'Lagkamrat i vardagen' : 'Vän och partner',
    'Vara närvarande och bidra med omtanke.',
  );
  const value = await item(
    'value',
    'Närvaro',
    'Ge det jag väljer min uppmärksamhet.',
  );
  await item('value', 'Nyfikenhet', 'Prova, lära och kunna ändra riktning.');
  if (!items.some((row) => row.kind === 'mission'))
    await item(
      'mission',
      shared
        ? 'En vardag vi trivs i tillsammans'
        : 'Ett liv med plats för det viktiga',
      'Fiktivt exempel: kombinera relationer, hälsa, lärande och vila.',
    );
  await item(
    'vision',
    'Mer lugn, fler gemensamma upplevelser',
    'En långsiktig riktning, inte en kravlista.',
  );
  await item(
    'principle',
    'Litet och hållbart',
    'Planera mindre än hela den tillgängliga tiden.',
  );
  await item(
    'boundary',
    'Lediga kvällar får vara lediga',
    'Minst två kvällar i veckan utan extra åtaganden.',
  );
  await item(
    'more',
    'Mer natur och samtal',
    'Promenader och middagar utan skärmar.',
  );
  await item(
    'less',
    'Mindre splittrad uppmärksamhet',
    'Färre samtidiga projekt.',
  );
  const assessments = (
    await client.get(root + '/assessments', assessmentsSchema)
  ).assessments;
  for (const [title, offset, ratings] of [
    ['Utgångsläge – demo', -60, [5, 6, 7, 5, 6, 4]],
    ['En månad senare – demo', -30, [6, 7, 7, 6, 6, 5]],
    ['Min senaste reflektion – demo', 0, [7, 8, 7, 6, 7, 6]],
  ] as const)
    await ensure(assessments, title, () =>
      client.post(
        root + '/assessments',
        {
          title,
          assessedOn: shift(today, offset),
          entries: areas.map((area, index) => ({
            areaId: area.id,
            satisfaction: ratings[index],
            target: [9, 9, 8, 7, 9, 9][index],
            working: 'Små återkommande stunder i veckan.',
            nextAction: 'Avsätt en stund på söndag.',
            importance: [9, 10, 7, 6, 8, 9][index],
            desired: 'Mer kontinuitet och mindre stress.',
            priority:
              index === 0 || index === 5
                ? 'Fokus den här månaden'
                : 'Behåll det som fungerar',
            reflection:
              'Privat fiktiv reflektion: jag vill lämna mer luft i kalendern.',
            improvement: 'Boka en liten stund varje vecka.',
          })),
        },
        assessmentSchema,
      ),
    );
  const goals = (await client.get(root + '/goals', goalsSchema)).goals;
  const definitions: GoalInput[] = [
    {
      type: 'qualitative',
      title: 'Lugnare vardagskvällar',
      areaId: areas[5]!.id,
      status: 'in_progress',
      baseline: null,
      current: null,
      target: null,
      unit: '',
      description: 'Två fria kvällar och en tydlig avslutning på arbetsdagen.',
      motivation: 'Återhämtning och tid tillsammans.',
      progressNote: 'Mobilen får vila efter middagen.',
    },
    {
      type: 'numeric',
      title: 'Läsa tolv böcker',
      areaId: areas[2]!.id,
      status: 'in_progress',
      baseline: '0',
      current: '7',
      target: '12',
      unit: 'böcker',
      description: 'En blandning av skönlitteratur och nya perspektiv.',
      motivation: 'Nyfikenhet.',
      progressNote: 'Fiktivt framsteg för att visa grafiken.',
    },
    {
      type: 'financial',
      title: 'Bygga en trygghetsbuffert',
      areaId: areas[4]!.id,
      status: 'in_progress',
      baseline: '0',
      current: '45000',
      target: '75000',
      unit: '',
      currency: 'SEK',
      description: 'Manuellt sparmål i demot.',
      motivation: 'Mindre ekonomisk stress.',
      progressNote: 'Beloppet är ett exempel, inte kontodata.',
    },
    {
      type: 'milestone',
      title: 'En helg i naturen',
      areaId: areas[1]!.id,
      status: 'in_progress',
      baseline: null,
      current: null,
      target: null,
      unit: '',
      description: 'Planera och genomföra en enkel utflykt.',
      motivation: 'Gemensamma minnen.',
      progressNote: 'Plats vald, utrustning återstår.',
    },
    {
      type: 'frequency',
      title: 'Rörelse tre gånger i veckan',
      areaId: areas[0]!.id,
      status: 'in_progress',
      baseline: null,
      current: null,
      target: null,
      unit: '',
      periodStart: week,
      periodEnd: shift(week, 6),
      currentCount: 2,
      targetCount: 3,
      description: 'Promenad, cykel eller ett kort pass.',
      motivation: 'Mer energi.',
      progressNote: 'Två av tre tillfällen i exemplet.',
    },
    {
      type: 'qualitative',
      title: 'Rensa hallen',
      areaId: areas[3]!.id,
      status: 'completed',
      baseline: null,
      current: null,
      target: null,
      unit: '',
      description: 'En tydlig plats för vardagssaker.',
      motivation: 'En enklare morgon.',
      progressNote: 'Klart – behåll den enkla rutinen.',
    },
  ];
  const seededGoals: Goal[] = [];
  for (const definition of definitions)
    seededGoals.push(
      await ensure(goals, definition.title, () =>
        client.post(
          root + '/goals',
          {
            ...definition,
            startDate: year + '-01-01',
            targetDate:
              (['financial', 'milestone'].includes(definition.type)
                ? year + 1
                : year) + '-12-31',
            assigneeId: client.session.user!.id,
          },
          goalSchema,
        ),
      ),
    );
  for (const planYear of [year, year + 1]) {
    const path = root + '/plans/' + planYear;
    let read = await client.get(path, annualRead);
    let plan =
      read.plan ??
      (await client.post(
        path,
        {
          timeZone: 'Europe/Stockholm',
          vision: shared
            ? 'Göra plats för gemensamma upplevelser.'
            : 'En hållbar vardag med energi och nyfikenhet.',
          theme:
            planYear === year
              ? 'Lugn riktning, små steg'
              : 'Mer plats för upplevelser',
          priorities: 'Hälsa, relationer och ekonomisk trygghet.',
          more: 'Natur, samtal och tid att läsa.',
          less: 'Splittring och fullbokade kvällar.',
          quarters: [1, 2, 3, 4].map((quarter) => ({
            quarter,
            theme: ['Grunda', 'Utforska', 'Uppleva', 'Samla ihop'][quarter - 1],
            priorities: [
              'Hållbara rutiner',
              'Lärande och rörelse',
              'Tid tillsammans',
              'Reflektion och återhämtning',
            ][quarter - 1],
          })),
        },
        annualPlan,
      ));
    for (const goal of seededGoals)
      if (
        (planYear === year ||
          (['financial', 'milestone', 'qualitative'].includes(goal.type) &&
            goal.status !== 'completed')) &&
        !read.goals.some((row) => row.id === goal.id)
      ) {
        plan = await client.post(
          path + '/goals',
          { goalId: goal.id, attached: true, expectedVersion: plan.version },
          annualPlan,
        );
        read = { ...read, goals: [...read.goals, goal] };
      }
    const milestones = (await client.get(path + '/milestones', milestonesRead))
      .milestones;
    for (const [index, title] of [
      'Välj plats för utflykten',
      'Packning och utrustning klara',
      'Genomför helgen tillsammans',
      'Samla minnen och reflektera',
    ].entries())
      await ensure(milestones, title, async () => ({
        ...(await client.post(
          path + '/milestones',
          {
            title,
            description: 'Ett fiktivt delmål för att visa årsplanens samband.',
            successDefinition: 'Vi är överens och vet vad nästa steg är.',
            targetDate:
              planYear + ['-03-15', '-06-15', '-09-15', '-12-15'][index]!,
            areaId: areas[1]!.id,
            goalId: seededGoals[3]!.id,
            assigneeId: client.session.user!.id,
            status: planYear === year && index < 2 ? 'completed' : 'planned',
          },
          milestoneSchema,
        )),
        overdue: false,
      }));
    if (planYear === year) {
      const reviews = await client.get(path + '/reviews', reviewsRead);
      if (!reviews.reviews.length) {
        const periodIndex = Math.max(1, Number(today.slice(5, 7)) - 1);
        if (
          !reviews.contributions.some(
            (row) =>
              row.authorId === client.session.user!.id &&
              row.periodType === 'monthly' &&
              row.periodIndex === periodIndex,
          )
        )
          await client.post(
            path + '/contributions',
            {
              periodType: 'monthly',
              periodIndex,
              expectedVersion: 0,
              body: 'Fiktiv reflektion: färre prioriteringar gjorde veckan lättare.',
            },
            contributionSchema,
          );
        await client.post(
          path + '/reviews',
          {
            periodType: 'monthly',
            periodIndex,
            expectedPlanVersion: (await client.get(path, annualRead)).plan!
              .version,
            conclusion: 'Det lilla och regelbundna fungerade bäst.',
            nextSteps: 'Behåll luft i kalendern och följ upp bufferten.',
          },
          reviewSchema,
        );
      }
    }
  }
  const projects = (await client.get(root + '/projects', projectsRead))
    .projects;
  const trip = await ensure(projects, 'Planera naturhelgen', () =>
    client.post(
      root + '/projects',
      {
        title: 'Planera naturhelgen',
        description: 'Ett exempelprojekt med uppgifter och checklista.',
        outcome: 'En enkel helg som alla ser fram emot.',
        areaId: areas[1]!.id,
        goalId: seededGoals[3]!.id,
        assigneeId: client.session.user!.id,
        status: 'in_progress',
        startDate: shift(today, -7),
        targetDate: shift(today, 30),
      },
      projectSchema,
    ),
  );
  await ensure(projects, 'Lugnare morgnar', () =>
    client.post(
      root + '/projects',
      {
        title: 'Lugnare morgnar',
        description: 'Små förbättringar i vardagen.',
        status: 'planned',
        areaId: areas[3]!.id,
      },
      projectSchema,
    ),
  );
  await ensure(projects, 'Fotoboken får vänta', () =>
    client.post(
      root + '/projects',
      {
        title: 'Fotoboken får vänta',
        description: 'Visar ett medvetet pausat projekt.',
        status: 'paused',
        areaId: areas[1]!.id,
      },
      projectSchema,
    ),
  );
  const templates = (
    await client.get(root + '/checklist-templates', templatesRead)
  ).templates;
  await ensure(templates, 'Packa för en naturhelg', () =>
    client.post(
      root + '/checklist-templates',
      {
        title: 'Packa för en naturhelg',
        entries: [
          'Regnkläder och varma lager',
          'Vattenflaska och matsäck',
          'Karta och laddad telefon',
          'Första hjälpen',
        ],
      },
      templateSchema,
    ),
  );
  const tasks = (await client.get(root + '/tasks', tasksRead)).tasks;
  for (const [index, title] of [
    'Jämför två utflyktsmål',
    shared ? 'Fördela packningen' : 'Gör en packlista',
    'Boka boende',
    'Planera veckans middagar',
    'Läs ett kapitel',
    'Idé: prova keramik',
    'Samla favoritrecept',
  ].entries()) {
    const task: Partial<TaskInput> & { title: string } = {
      title,
      description: 'Fiktiv uppgift. Prova att ändra status eller datum.',
      status:
        index === 0
          ? 'completed'
          : index === 1
            ? 'in_progress'
            : index === 5
              ? 'inbox'
              : index === 6
                ? 'paused'
                : 'planned',
      priority: index < 3 ? 'high' : 'normal',
      plannedDate: index === 5 ? null : shift(today, index - 1),
      dueDate: index === 2 ? shift(today, -1) : shift(today, index + 2),
      projectId: index < 3 ? trip.id : null,
      goalId: index < 3 ? seededGoals[3]!.id : null,
      areaId: index < 3 ? areas[1]!.id : areas[3]!.id,
      assigneeId: client.session.user!.id,
      checklist:
        index === 1
          ? [
              { id: randomUUID(), text: 'Regnkläder', done: true },
              { id: randomUUID(), text: 'Matsäck', done: false },
            ]
          : [],
    };
    await ensure(tasks, title, () =>
      client.post(root + '/tasks', task, taskSchema),
    );
  }
  const view = await client.get(
    root + '/calendar/view?from=' + shift(week, -7) + '&to=' + shift(week, 35),
    calendarView,
  );
  for (const [offset, title, category, time] of [
    [
      0,
      shared ? 'Promenad med Sam' : 'Promenad utan skärm',
      'recovery',
      shared ? '16:30' : '18:00',
    ],
    [
      1,
      shared ? 'Gemensam fika' : 'Middag med Sam',
      'activity',
      shared ? '14:00' : '18:00',
    ],
    [
      3,
      shared ? 'Besök på biblioteket' : 'En stund att läsa',
      'recovery',
      shared ? '11:00' : '18:00',
    ],
  ] as const) {
    if (!view.events.some((event) => event.title === title))
      await client.post(
        root + '/calendar/events',
        {
          kind: 'timed',
          title,
          description: 'Fiktiv kalenderbokning.',
          location: offset === 1 ? 'Hemma' : 'Nära hemmet',
          category,
          participantIds: [client.session.user!.id],
          localStart: shift(today, offset) + 'T' + time,
          timeZone: 'Europe/Stockholm',
          durationMinutes: 60,
          disambiguation: 'reject',
        },
        eventSchema,
      );
  }
  if (!view.events.some((event) => event.title === 'Ledig dag tillsammans'))
    await client.post(
      root + '/calendar/events',
      {
        kind: 'all_day',
        title: 'Ledig dag tillsammans',
        description: 'Lämna plats för det spontana.',
        location: '',
        category: 'recovery',
        participantIds: [],
        startDate: shift(today, 5),
        endDate: shift(today, 6),
      },
      eventSchema,
    );
  const recurring = (await client.get(root + '/recurrence', recurrenceList))
    .series;
  for (const input of [
    {
      kind: 'task',
      template: {
        title: 'Veckans lilla hemfix',
        plannedDate: shift(today, 2),
        description: 'En sak i taget.',
        checklist: ['Välj en liten sak', 'Gör klart och släpp resten'],
      },
      rule: { frequency: 'weekly', interval: 1, until: shift(today, 30) },
    },
    {
      kind: 'event',
      template: {
        kind: 'timed',
        title: shared
          ? 'Planera nästa vecka ihop'
          : 'Söndagsstund för planering',
        description: 'Se tillbaka och välj nästa steg.',
        location: 'Hemma',
        category: 'review',
        participantIds: [],
        localStart: shift(week, 6) + (shared ? 'T18:30' : 'T17:00'),
        timeZone: 'Europe/Stockholm',
        durationMinutes: 30,
        disambiguation: 'reject',
      },
      rule: { frequency: 'weekly', interval: 1, until: shift(today, 30) },
    },
  ] as RecurrenceInput[])
    if (
      !recurring.some(
        (series) => series.template.title === input.template.title,
      )
    ) {
      const expectedPreview = await client.post(
        root + '/recurrence/preview',
        input,
        recurrencePreview,
      );
      await client.post(
        root + '/recurrence',
        { requestId: randomUUID(), input, expectedPreview },
        seriesSchema,
      );
    }
  for (const weekStart of [shift(week, -7), week]) {
    const path = root + '/weekly/' + weekStart,
      current = await client.get(path, weeklyView);
    if (!current.plan)
      await client.post(
        path,
        {
          expectedVersion: 0,
          focus: 'Lugn riktning, inte en full kalender.',
          reflection: 'Det blev lättare när jag valde färre saker.',
          recovery: 'Två fria kvällar och en promenad utan skärm.',
          priorities: [
            {
              id: randomUUID(),
              title: 'Göra plats för återhämtning',
              why: 'Energi till det viktiga.',
              areaId: areas[5]!.id,
              roleId: role.id,
              valueId: value.id,
              goalId: seededGoals[0]!.id,
            },
            {
              id: randomUUID(),
              title: 'Ta nästa steg med naturhelgen',
              why: 'Något att se fram emot.',
              areaId: areas[1]!.id,
              roleId: null,
              valueId: value.id,
              goalId: seededGoals[3]!.id,
            },
          ],
        },
        weeklyPlanSchema,
      );
    if (
      !current.contributions.some(
        (row) => row.authorId === client.session.user!.id,
      )
    )
      await client.post(
        path + '/contribution',
        {
          expectedVersion: 0,
          body: 'Fiktivt bidrag: en lugn middag blev veckans bästa stund.',
        },
        weeklyContributionSchema,
      );
    if (
      weekStart !== week &&
      !(await client.get(path + '/reviews', weeklyReviewList)).reviews.length
    ) {
      const input = {
          conclusion: 'Färre prioriteringar gav mer närvaro.',
          nextSteps: 'Behåll en ledig kväll även nästa vecka.',
        },
        preview = await client.post(
          path + '/review-preview',
          input,
          weeklyReviewPreview,
        );
      await client.post(
        path + '/reviews',
        {
          ...input,
          requestId: randomUUID(),
          expectedContext: preview.expectedContext,
        },
        weeklyReviewSchema,
      );
    }
  }
  const reminders = await client.get(root + '/reminders', reminderView);
  if (!reminders.preference.enabled)
    await client.post(
      root + '/reminders/preferences',
      { enabled: true, expectedVersion: reminders.preference.version },
      reminderPreference,
    );
  if (
    !reminders.reminders.some(
      (row) => row.title === 'En stund för veckoreflektion',
    )
  )
    await client.post(
      root + '/reminders',
      {
        id: randomUUID(),
        title: 'En stund för veckoreflektion',
        localStart: shift(today, 1) + 'T19:00',
        timeZone: 'Europe/Stockholm',
        disambiguation: 'reject',
        weekStart: week,
      },
      reminderSchema,
    );
  await seedFinance(client, root, today);
  return { areas, assessment: assessments.at(-1)!, week, today };
}
