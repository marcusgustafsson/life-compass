import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';
import { login, command } from './wheel-fixtures';
import { shift } from '../apps/api/src/demo/dates';
import { seedDemo, demoAccount } from '../apps/api/src/demo/seed';
import { DemoClient } from '../apps/api/src/demo/client';

test('adds the week examples to existing demo workspaces once and preserves renamed tasks', async ({
  page,
  system,
}) => {
  const demo = new DemoClient(page.request, system.url);
  const actor = await demo.login(demoAccount);
  const id = actor.personalWorkspaceId;
  const root = '/api/workspaces/' + id;
  await command(page, system.url, root + '/compass', {
    kind: 'principle',
    title: 'Det här är en demo',
    description: '',
    desired: '',
    principles: '',
  });
  await seedDemo(system.url);
  const read = async () =>
    (await (await page.request.get(system.url + root + '/tasks')).json()).tasks;
  const before = await read();
  const task = before.find(
    (row: { title: string }) => row.title === 'Boka en ledig kväll',
  );
  expect(task).toBeDefined();
  await command(page, system.url, root + '/tasks/' + task.id + '/edit', {
    ...task,
    title: 'Min egen kväll',
    expectedVersion: task.version,
  });
  await seedDemo(system.url);
  const after = await read();
  expect(after).toHaveLength(before.length);
  expect(after).toContainEqual(
    expect.objectContaining({ id: task.id, title: 'Min egen kväll' }),
  );
});

test('one live week links direction, counts, editable tasks, day selection and authorized sources', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'alex@example.test');
  const g = await command(page, system.url, '/api/groups', { name: 'Hemma' });
  const { workspaceId: group } = await (
    await page.request.get(system.url + '/api/groups/' + g.id)
  ).json();
  const mine = u.personalWorkspaceId;
  const root = '/api/workspaces/' + mine;
  const { currentWeek, asOf } = await (
    await page.request.get(system.url + root + '/weekly/context')
  ).json();
  const other = asOf === currentWeek ? shift(asOf, 1) : currentWeek;
  await command(page, system.url, root + '/weekly/' + currentWeek, {
    expectedVersion: 0,
    focus: 'Skapa utrymme för lugn och återhämtning',
    reflection: 'Privat veckonotering',
    recovery: 'En promenad efter middagen',
    priorities: [],
  });
  for (const [id, title, status] of [
    [mine, 'Boka en ledig kväll', 'planned'],
    [group, 'Förbered utflykten', 'completed'],
  ])
    await command(page, system.url, '/api/workspaces/' + id + '/tasks', {
      title,
      status,
      plannedDate: asOf,
    });
  for (const [id, date, title] of [
    [mine, asOf, 'Morgonpromenad'],
    [group, other, 'Picknick vid sjön'],
  ])
    await command(
      page,
      system.url,
      '/api/workspaces/' + id + '/calendar/events',
      {
        kind: 'timed',
        title,
        description: '',
        location: '',
        category: 'activity',
        participantIds: [],
        localStart: date + 'T12:30',
        timeZone: 'Europe/Stockholm',
        durationMinutes: 60,
        disambiguation: 'reject',
      },
    );
  await page.goto(system.url + '/overview');
  const stats = page.getByRole('region', { name: 'Veckans överblick' });
  await expect(stats).toContainText('1 av 2');
  await expect(
    page.getByText('Skapa utrymme för lugn och återhämtning'),
  ).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Privat veckonotering');
  const coming = page.getByRole('region', { name: 'Kommande' });
  await expect(coming).toContainText('Morgonpromenad');
  await expect(coming.getByRole('button')).toHaveCount(7);
  const list = page.getByRole('region', { name: 'Checklista' });
  await expect(
    list.getByRole('checkbox', { name: 'Förbered utflykten' }),
  ).toBeChecked();
  await expect(
    list.getByRole('listitem').filter({ hasText: 'Förbered utflykten' }),
  ).toContainText('Hemma');
  await expect(
    page
      .getByRole('region', { name: 'Arbetsytor' })
      .getByRole('heading', { name: 'Uppgifter och projekt' }),
  ).toHaveCount(0);
  await expect(page.getByText('Årsplaner', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('overview.png') });
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await list.getByRole('checkbox', { name: 'Boka en ledig kväll' }).check();
  await expect(stats).toContainText('2 av 2');
  await coming
    .getByRole('button')
    .nth(other === currentWeek ? 0 : 1)
    .press('Enter');
  await expect(coming).toContainText('Picknick vid sjön');
  await expect(coming.getByRole('link', { name: /Picknick/ })).toHaveAttribute(
    'href',
    '/workspaces/' + group + '/calendar?date=' + other + '&view=day',
  );
  await page.getByRole('button', { name: 'Skapa nytt' }).click();
  await page.getByRole('button', { name: 'Ny uppgift', exact: true }).click();
  await expect(list.getByLabel('Ny uppgift')).toBeFocused();
  await list.getByLabel('Ny uppgift').fill('Handla te');
  await list.getByLabel('Ny uppgift').press('Enter');
  await expect(stats).toContainText('2 av 3');
  await list.getByRole('checkbox', { name: 'Förbered utflykten' }).uncheck();
  await expect(stats).toContainText('1 av 3');
  await list.getByRole('combobox', { name: 'Spara i' }).selectOption(group);
  await list.getByLabel('Ny uppgift').fill('Ta med en termos');
  await list.getByLabel('Ny uppgift').press('Enter');
  await expect(stats).toContainText('1 av 4');
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(group);
  await expect(stats).toContainText('0 av 2');
  await expect(
    list.getByRole('checkbox', { name: 'Ta med en termos' }),
  ).toBeVisible();
  await expect(
    list.getByRole('checkbox', { name: 'Förbered utflykten' }),
  ).not.toBeChecked();
  await expect(page.locator('main')).not.toContainText(
    /Boka en ledig kväll|Morgonpromenad|Handla te|Skapa utrymme/,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('recovers a failed week without inventing zero counts', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'retry@example.test');
  await page.route(
    '**/weekly/context',
    (route) => route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
  await expect(page.getByRole('alert')).toContainText(
    'Veckan kunde inte hämtas',
  );
  await expect(page.getByText('Genomförda uppgifter')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hämta veckan igen' }).click();
  await expect(page.getByText('Genomförda uppgifter')).toBeVisible();
});

test('starts the authorized task read in parallel but waits for the week before exposing a list', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'parallel@example.test');
  const root = '/api/workspaces/' + u.personalWorkspaceId;
  await command(page, system.url, root + '/tasks', {
    title: 'Väntar på veckan',
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/weekly/context', async (route) => {
    await gate;
    await route.continue();
  });
  const tasks = page.waitForResponse('**' + root + '/tasks', { timeout: 5000 });
  try {
    await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
    expect((await tasks).ok()).toBe(true);
    await expect(
      page.getByRole('checkbox', { name: 'Väntar på veckan' }),
    ).toHaveCount(0);
  } finally {
    release();
  }
  await expect(
    page.getByRole('checkbox', { name: 'Väntar på veckan' }),
  ).toBeVisible();
});

test('calendar switches between today and the whole week with local times, open tasks and scoped links', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'agenda@example.test');
  const g = await command(page, system.url, '/api/groups', { name: 'Vänner' });
  const { workspaceId: group } = await (
    await page.request.get(system.url + '/api/groups/' + g.id)
  ).json();
  const mine = u.personalWorkspaceId;
  const root = '/api/workspaces/' + mine;
  const { currentWeek, asOf } = await (
    await page.request.get(system.url + root + '/weekly/context')
  ).json();
  const second = shift(currentWeek, 1);
  await command(page, system.url, root + '/calendar/events', {
    kind: 'timed',
    title: 'Kvällståget',
    description: 'Dold anteckning',
    location: '',
    category: 'activity',
    participantIds: [],
    localStart: currentWeek + 'T23:30',
    timeZone: 'Europe/Stockholm',
    durationMinutes: 90,
    disambiguation: 'reject',
  });
  await command(
    page,
    system.url,
    '/api/workspaces/' + group + '/calendar/events',
    {
      kind: 'all_day',
      title: 'Skogsdag',
      description: '',
      location: '',
      category: 'activity',
      participantIds: [],
      startDate: second,
      endDate: shift(second, 1),
    },
  );
  for (const [title, status] of [
    ['Boka biljetter', 'planned'],
    ['Ta med karta', 'completed'],
    ['Vänta med detta', 'paused'],
  ]) {
    await command(page, system.url, root + '/tasks', {
      title,
      status,
      plannedDate: second,
    });
  }
  await page.goto(system.url + '/overview');
  const agenda = page.getByRole('region', { name: 'Kommande' });
  const day = agenda.getByRole('radio', { name: 'Dag', exact: true });
  const week = agenda.getByRole('radio', { name: 'Vecka', exact: true });
  await expect(day).toBeChecked();
  await expect(agenda.locator('[aria-current=date]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await day.press('ArrowRight');
  await expect(week).toBeChecked();
  await expect(agenda.getByRole('heading', { level: 3 })).toHaveCount(7);
  await expect(agenda.getByRole('link', { name: 'Kvällståget' })).toHaveCount(
    2,
  );
  await expect(agenda.getByRole('link', { name: 'Skogsdag' })).toHaveCount(1);
  await expect(agenda).toContainText('23:30');
  await expect(agenda).toContainText('01:00');
  await expect(agenda).toContainText('Hela dagen');
  await expect(agenda).not.toContainText('Dold anteckning');
  await agenda.getByText('1 uppgift kvar', { exact: true }).click();
  await expect(
    agenda.getByRole('link', { name: /Boka biljetter/ }),
  ).toHaveAttribute(
    'href',
    '/workspaces/' + mine + '/calendar?date=' + second + '&view=day',
  );
  await expect(agenda).not.toContainText(/Ta med karta|Vänta med detta/);
  await agenda.getByText('Öppna kalender', { exact: true }).click();
  await expect(agenda.getByRole('link', { name: 'Vänner' })).toHaveAttribute(
    'href',
    '/workspaces/' + group + '/calendar?date=' + asOf + '&view=week',
  );
  await agenda.getByText('Öppna kalender', { exact: true }).click();
  await agenda.screenshot({ path: info.outputPath('agenda.png') });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await agenda
    .getByRole('heading', { level: 3 })
    .nth(1)
    .getByRole('button')
    .click();
  await expect(day).toBeChecked();
  await expect(agenda.getByRole('button').nth(1)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(agenda.getByRole('button').nth(1)).toBeFocused();
  await expect(agenda.getByRole('link', { name: 'Skogsdag' })).toHaveAttribute(
    'href',
    '/workspaces/' + group + '/calendar?date=' + second + '&view=day',
  );
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(group);
  await agenda.getByRole('radio', { name: 'Vecka', exact: true }).check();
  await expect(agenda).not.toContainText(/Kvällståget|Boka biljetter/);
  await expect(
    agenda.getByRole('link', { name: 'Öppna kalender' }),
  ).toHaveAttribute(
    'href',
    '/workspaces/' + group + '/calendar?date=' + asOf + '&view=week',
  );
});

test('weekly activity shortcut reaches the calendar and keeps the mode during revalidation', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'shortcut@example.test');
  await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
  const agenda = page.getByRole('region', { name: 'Kommande' });
  const week = agenda.getByRole('radio', { name: 'Vecka', exact: true });
  const shortcut = page.getByRole('button', { name: /Planerade aktiviteter/ });
  await expect(shortcut).toBeVisible();
  await shortcut.press('Enter');
  await expect(week).toBeFocused();
  await expect(week).toBeChecked();
  await expect(week).toBeInViewport();
  expect((await agenda.boundingBox())!.y).toBeLessThan(80);
  await expect(
    agenda.getByText('Inga aktiviteter', { exact: true }),
  ).toHaveCount(7);
  const loaded = page.waitForResponse('**/weekly/context');
  await page.evaluate(() => {
    dispatchEvent(new Event('offline'));
    dispatchEvent(new Event('online'));
  });
  await loaded;
  await expect(week).toBeChecked();
  await expect(
    agenda.getByText('Inga aktiviteter', { exact: true }),
  ).toHaveCount(7);
  await page.emulateMedia({ forcedColors: 'active' });
  const dateButton = agenda
    .getByRole('heading', { level: 3 })
    .first()
    .getByRole('button');
  const textColor = await dateButton.evaluate(
    (el) => getComputedStyle(el).color,
  );
  await expect(dateButton.locator('svg')).toHaveCSS('stroke', textColor);
});

test('opens with a private invitation, then shows named choices without writing or inferring a partner', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'solo@example.test');
  const posts: string[] = [];
  page.on('request', (req) => {
    if (req.method() !== 'GET' && req.url().includes('/api/'))
      posts.push(req.url());
  });
  const main = page.getByRole('main');
  await page.goto(system.url + '/overview');
  await expect(
    main.getByRole('heading', { name: 'Hur har du det just nu?' }),
  ).toBeVisible();
  await expect(
    main.getByRole('link', { name: 'Guidade övningar' }),
  ).toHaveAttribute(
    'href',
    '/workspaces/' + u.personalWorkspaceId + '/compass?exercises=1',
  );
  await expect(main.getByText('Välj grupp för samtalet')).toHaveCount(0);
  for (let i = 0; i < 2; i++)
    await command(page, system.url, '/api/groups', { name: 'Hemma' });
  await page.reload();
  const question = main.getByRole('region', { name: 'Veckans riktning' });
  await expect(
    question.getByRole('heading', { name: 'Vad behöver du eller ni just nu?' }),
  ).toBeVisible();
  await expect(
    question.getByRole('link', { name: /Planera tillsammans/ }),
  ).toHaveCount(0);
  await question.getByText('Välj grupp för samtalet').press('Enter');
  const choices = question.getByRole('link', { name: /Hemma/ });
  await expect(choices).toHaveCount(2);
  const names = await choices.allTextContents();
  expect(new Set(names).size).toBe(2);
  const link = choices.last();
  const id = (await link.getAttribute('href'))!.split('/')[2];
  await link.click();
  await expect(page).toHaveURL(system.url + '/workspaces/' + id + '/week');
  await expect(
    page.getByRole('button', { name: 'Starta veckostunden' }),
  ).toBeVisible();
  expect(posts).toEqual([]);
});

test('puts the right missions and priorities before the agenda and tasks without publishing notes', async ({
  page,
  system,
}) => {
  const me = await login(page, system.url, 'priority@example.test');
  const g = await command(page, system.url, '/api/groups', {
    name: 'Vi hemma',
  });
  const { workspaceId: group } = await (
    await page.request.get(system.url + '/api/groups/' + g.id)
  ).json();
  const mine = me.personalWorkspaceId;
  const { currentWeek } = await (
    await page.request.get(
      system.url + '/api/workspaces/' + mine + '/weekly/context',
    )
  ).json();
  for (const [id, title, priority] of [
    [mine, 'Egen riktning', 'Tid för en bok'],
    [group, 'Gemensam riktning', 'En kväll ute'],
  ] as const) {
    const root = '/api/workspaces/' + id;
    await command(page, system.url, root + '/compass', {
      kind: 'mission',
      title,
    });
    await command(page, system.url, root + '/weekly/' + currentWeek, {
      expectedVersion: 0,
      focus: '',
      recovery: '',
      reflection: 'Dold tanke',
      priorities: [
        {
          id: crypto.randomUUID(),
          title: priority,
          why: 'Dold anledning',
          goalId: null,
          areaId: null,
          valueId: null,
          roleId: null,
        },
      ],
    });
  }
  await page.goto(system.url + '/overview');
  const main = page.getByRole('main');
  await expect
    .soft(main.getByText('Samlad översikt', { exact: true }))
    .toHaveCount(1);
  const priorities = main.getByRole('region', {
    name: 'Veckans prioriteringar',
  });
  await expect(priorities).toContainText('Tid för en bok');
  await expect(priorities).toContainText('En kväll ute');
  await expect(priorities).toContainText('Vi hemma');
  await expect(main).not.toContainText(/Dold tanke|Dold anledning/);
  const regions = [
    'Veckans riktning',
    'Mitt livsuppdrag',
    'Vårt livsuppdrag',
    'Veckans prioriteringar',
    'Kommande',
    'Checklista',
    'Veckans överblick',
  ];
  const sequence = main.getByRole('region').filter({ visible: true });
  await expect(main.getByRole('region', { name: 'Checklista' })).toBeVisible();
  await expect
    .poll(async () =>
      (
        await sequence.evaluateAll((nodes) =>
          nodes.map((el) => el.getAttribute('aria-label')),
        )
      ).filter((name) => name && regions.includes(name)),
    )
    .toEqual(regions);
  await expect(main.getByText('Egen riktning', { exact: true })).toHaveCount(1);
  await expect(
    main.getByText('Gemensam riktning', { exact: true }),
  ).toHaveCount(1);

  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().includes('/api/'))
      writes.push(new URL(request.url()).pathname);
  });
  for (const [link, audience, destination] of [
    ['Guidade övningar', 'Bara du kan läsa dina svar.', mine],
    ['Planera tillsammans med Vi hemma', 'Hela gruppen · Vi hemma', group],
  ] as const) {
    await main.getByRole('link', { name: link, exact: true }).press('Enter');
    await expect(page).toHaveURL(
      system.url + '/workspaces/' + destination + '/compass?exercises=1',
    );
    await expect(main.getByText(audience)).toBeVisible();
    await page.goBack();
    await expect(
      priorities.getByRole('link', {
        name: 'Öppna veckoplanering för Mitt liv',
      }),
    ).toHaveAttribute('href', '/workspaces/' + mine + '/week/' + currentWeek);
  }
  const calendar = main.getByRole('region', { name: 'Kommande' });
  await expect(calendar.locator('button[aria-current="date"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await main.getByRole('button', { name: 'Skapa nytt' }).press('Enter');
  await main
    .getByRole('button', { name: 'Ny uppgift', exact: true })
    .press('Enter');
  const checklist = main.getByRole('region', { name: 'Checklista' });
  const task = checklist.getByLabel('Ny uppgift');
  await expect(task).toBeFocused();
  await expect(checklist.getByLabel('Lista för')).toHaveValue(mine);
  await expect(checklist).toContainText('Bara du ser den här listan.');
  expect(writes).toEqual([]);
  await task.fill('Välj en bok');
  await task.press('Enter');
  await expect(
    checklist.getByRole('checkbox', { name: 'Välj en bok' }),
  ).toBeVisible();
  expect(writes).toEqual(['/api/workspaces/' + mine + '/tasks']);
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(group);
  await expect(
    main.getByRole('heading', { name: 'Hur har vi det?' }),
  ).toBeVisible();
  await expect(priorities).toContainText('En kväll ute');
  await expect(main).not.toContainText(
    /Egen riktning|Tid för en bok|Välj en bok/,
  );
  await expect(
    main.getByRole('link', { name: 'Vår veckostund' }),
  ).toHaveAttribute('href', '/workspaces/' + group + '/week');
});
