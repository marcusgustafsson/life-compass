import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
async function command(
  page: Page,
  base: string,
  path: string,
  body: object,
  method = 'POST',
) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const r = await page.request.fetch(base + path, {
    method,
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(r.ok()).toBe(true);
  return r.json();
}
async function login(page: Page, base: string, email: string) {
  await command(page, base, '/api/development/accounts', {
    email,
    displayName: email.split('@')[0],
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user;
}

test('captures, organizes and completes tasks with a project, subtask, checklist and conflict recovery', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'tasks@example.test'),
    base = '/workspaces/' + user.personalWorkspaceId,
    p = '/api' + base;
  await page.goto(system.url + base + '/tasks');
  await page.getByLabel('Fånga en uppgift').fill('Ordna helgen');
  await page.getByLabel('Fånga en uppgift').press('Enter');
  const task = page.getByRole('article', { name: 'Ordna helgen', exact: true });
  await expect(task).toContainText('Inkorg');
  await page.getByRole('link', { name: 'Projekt', exact: true }).click();
  await page.getByRole('button', { name: 'Nytt projekt', exact: true }).click();
  await page.getByLabel('Projektets namn').fill('En lugn helg');
  await page.getByLabel('Önskat resultat').fill('Tid tillsammans');
  await page.getByRole('button', { name: 'Spara projekt' }).click();
  await page
    .getByRole('article', { name: 'En lugn helg', exact: true })
    .getByRole('link', { name: 'Öppna projekt' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'En lugn helg', level: 1 }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Uppgifter', exact: true }).click();
  await task.getByRole('button', { name: 'Redigera uppgift' }).click();
  await page
    .getByLabel('Projekt', exactOption())
    .selectOption({ label: 'En lugn helg' });
  await page.getByLabel('Status', { exact: true }).selectOption('planned');
  await page.getByLabel('Planerat datum').fill('2027-01-03');
  await page.getByLabel('Senast klart').fill('2027-01-04');
  await page.getByRole('button', { name: 'Lägg till checklistpunkt' }).click();
  await page
    .getByLabel('Checklistpunkt 1', { exact: true })
    .fill('Packa vatten');
  await page.getByRole('button', { name: 'Spara uppgift' }).click();
  await task.getByRole('button', { name: 'Ny underuppgift' }).click();
  await page.getByLabel('Uppgiftens namn').fill('Boka tåget');
  await page.getByRole('button', { name: 'Spara uppgift' }).click();
  await expect(
    page.getByRole('article', { name: 'Boka tåget', exact: true }),
  ).toContainText('Ordna helgen');
  await task
    .getByRole('checkbox', { name: 'Packa vatten', exact: true })
    .check();
  await expect(
    task.getByRole('checkbox', { name: 'Packa vatten', exact: true }),
  ).toBeChecked();
  await task.getByRole('button', { name: 'Markera klar', exact: true }).click();
  await expect(task).toContainText('Klart');
  await expect(
    page.getByRole('article', { name: 'Boka tåget', exact: true }),
  ).toContainText('Inkorg');
  await task.getByRole('button', { name: 'Öppna igen' }).click();
  await task.getByRole('button', { name: 'Redigera uppgift' }).click();
  await page.getByLabel('Uppgiftens namn').fill('Mitt utkast');
  const rows = await (await page.request.get(system.url + p + '/tasks')).json(),
    current = rows.tasks.find(
      (t: { title: string }) => t.title === 'Ordna helgen',
    );
  await command(page, system.url, p + '/tasks/' + current.id + '/edit', {
    ...current,
    description: 'Ändrat parallellt',
    expectedVersion: current.version,
  });
  await page.getByRole('button', { name: 'Spara uppgift' }).click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await expect(page.getByLabel('Uppgiftens namn')).toHaveValue('Mitt utkast');
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(page.getByLabel('Beskrivning', { exact: true })).toHaveValue(
    'Ändrat parallellt',
  );
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await task.getByRole('button', { name: 'Arkivera uppgift' }).click();
  await expect(task).toHaveCount(0);
  await page.getByLabel('Visa arkiverade', { exact: true }).check();
  await task.getByRole('button', { name: 'Återställ uppgift' }).click();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('tasks-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
function exactOption() {
  return { exact: true };
}
test('shares group tasks while denying private tasks and clears drafts after revoked membership', async ({
  page,
  browser,
  system,
}) => {
  const context = await browser.newContext(),
    owner = await context.newPage();
  try {
    const member = await login(page, system.url, 'member@example.test'),
      alex = await login(owner, system.url, 'owner@example.test');
    await command(
      owner,
      system.url,
      '/api/workspaces/' + alex.personalWorkspaceId + '/tasks',
      { title: 'Bara privat' },
    );
    const group = await command(owner, system.url, '/api/groups', {
        name: 'Vännernas helg',
      }),
      invite = await command(
        owner,
        system.url,
        '/api/groups/' + group.id + '/invitations',
        { email: 'member@example.test' },
      );
    await command(
      page,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const w = (
        await (
          await owner.request.get(system.url + '/api/groups/' + group.id)
        ).json()
      ).workspaceId,
      p = '/api/workspaces/' + w;
    const task = await command(owner, system.url, p + '/tasks', {
      title: 'Gemensam utflykt',
      assigneeId: member.id,
    });
    await page.goto(system.url + '/workspaces/' + w + '/tasks');
    await expect(page.getByText('Bara privat', { exact: true })).toHaveCount(0);
    const card = page.getByRole('article', {
      name: 'Gemensam utflykt',
      exact: true,
    });
    await card.getByRole('button', { name: 'Markera klar' }).click();
    await expect(card).toContainText('Klart');
    expect(
      (
        await page.request.get(
          system.url + '/api/workspaces/' + alex.personalWorkspaceId + '/tasks',
        )
      ).status(),
    ).toBe(404);
    await card.getByRole('button', { name: 'Redigera uppgift' }).click();
    await page.getByLabel('Uppgiftens namn').fill('Hemligt utkast');
    const current = (
      await (await owner.request.get(system.url + p + '/tasks')).json()
    ).tasks.find((t: { id: string }) => t.id === task.id);
    await command(owner, system.url, p + '/tasks/' + task.id + '/edit', {
      ...current,
      title: 'Ändrat av ägaren',
      expectedVersion: current.version,
    });
    await page.getByRole('button', { name: 'Spara uppgift' }).click();
    await expect(page.getByRole('alert')).toContainText('ändrats');
    await command(
      owner,
      system.url,
      '/api/groups/' + group.id + '/members/' + member.id,
      {},
      'DELETE',
    );
    await page.getByRole('button', { name: 'Hämta senaste version' }).click();
    await expect(page.getByLabel('Uppgiftens namn')).toHaveCount(0);
    await expect(page.getByText('Vännernas helg', { exact: true })).toHaveCount(
      0,
    );
    await expect(card).toHaveCount(0);
  } finally {
    await context.close();
  }
});
test('keeps task filters through sign-in and rejects unknown filter values', async ({
  page,
  system,
}) => {
  const w = '00000000-0000-4000-8000-000000000001',
    g = '00000000-0000-4000-8000-000000000002',
    path = '/workspaces/' + w + '/tasks?goal=' + g;
  await page.goto(system.url + path);
  await expect(
    page.getByRole('link', { name: 'Logga in eller skapa konto' }),
  ).toHaveAttribute('href', '/account?returnTo=' + encodeURIComponent(path));
  const user = await login(page, system.url, 'filters@example.test');
  await page.goto(
    system.url +
      '/workspaces/' +
      user.personalWorkspaceId +
      '/tasks?goal=invalid',
  );
  await expect(page.getByRole('alert')).toContainText('Filtret');
});
for (const kind of ['tasks', 'projects'] as const)
  test(
    'retains a newer ' + kind + ' draft after an earlier save completes late',
    async ({ page, system }) => {
      const user = await login(page, system.url, kind + 'late@example.test'),
        p = '/api/workspaces/' + user.personalWorkspaceId + '/' + kind;
      const resource = await command(page, system.url, p, {
        title: 'Tidigare',
      });
      await page.goto(
        system.url + '/workspaces/' + user.personalWorkspaceId + '/' + kind,
      );
      const edit = kind === 'tasks' ? 'Redigera uppgift' : 'Redigera projekt',
        field = kind === 'tasks' ? 'Uppgiftens namn' : 'Projektets namn',
        save = kind === 'tasks' ? 'Spara uppgift' : 'Spara projekt';
      await page.getByRole('button', { name: edit }).click();
      await page.getByLabel(field).fill('Sparat tidigare');
      let release!: () => void, started!: () => void;
      const gate = new Promise<void>((r) => (release = r)),
        arrived = new Promise<void>((r) => (started = r));
      await page.route(
        '**' + p + '/' + resource.id + '/edit',
        async (route) => {
          const response = await route.fetch();
          started();
          await gate;
          await route.fulfill({ response });
        },
      );
      await page.getByRole('button', { name: save }).click();
      await arrived;
      await expect(page.getByLabel(field)).toBeDisabled();
      if (kind === 'tasks')
        await expect(
          page.getByRole('button', { name: 'Lägg till checklistpunkt' }),
        ).toBeDisabled();
      await expect(
        page.getByRole('button', { name: 'Avbryt', exact: true }),
      ).toBeEnabled();
      await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
      await page.getByRole('button', { name: edit }).click();
      await page.getByLabel(field).fill('Nyare utkast');
      release();
      await expect(
        page.getByRole('article', { name: 'Sparat tidigare', exact: true }),
      ).toBeVisible();
      await expect(page.getByLabel(field)).toHaveValue('Nyare utkast');
    },
  );
test('discards the task editor and ignores a delayed private response after switching to a group', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'scope@example.test'),
    group = await command(page, system.url, '/api/groups', {
      name: 'Vännernas yta',
    }),
    w = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
  const personal = '/workspaces/' + user.personalWorkspaceId,
    shared = '/workspaces/' + w;
  await command(page, system.url, '/api' + personal + '/tasks', {
    title: 'Bara mitt',
  });
  await command(page, system.url, '/api' + shared + '/tasks', {
    title: 'Vår uppgift',
  });
  await page.goto(system.url + personal + '/tasks');
  await page.getByRole('button', { name: 'Redigera uppgift' }).click();
  await page.getByLabel('Uppgiftens namn').fill('Privat utkast');
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    arrived = new Promise<void>((r) => (started = r));
  await page.route('**/api' + personal + '/everyday/view', async (route) => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await arrived;
  await page.evaluate((path) => {
    history.pushState({}, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, shared + '/tasks');
  await expect(
    page.getByRole('article', { name: 'Vår uppgift', exact: true }),
  ).toBeVisible();
  release();
  await expect(page.getByText('Bara mitt', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Uppgiftens namn')).toHaveCount(0);
});

test('removes only the login marker while keeping both task filters and notifying another tab', async ({
  page,
  context,
  system,
}) => {
  const bea = await login(page, system.url, 'returnbea@example.test'),
    r = '/api/workspaces/' + bea.personalWorkspaceId;
  const project = await command(page, system.url, r + '/projects', {
    title: 'Valt projekt',
  });
  const goal = await command(page, system.url, r + '/goals', {
    type: 'qualitative',
    title: 'Valt mål',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'planned',
    baseline: null,
    current: null,
    target: null,
    unit: '',
  });
  await command(page, system.url, r + '/tasks', {
    title: 'Matchande uppgift',
    projectId: project.id,
    goalId: goal.id,
  });
  await command(page, system.url, r + '/tasks', { title: 'Utanför filtret' });
  const alex = await login(page, system.url, 'returnalex@example.test');
  await command(
    page,
    system.url,
    '/api/workspaces/' + alex.personalWorkspaceId + '/tasks',
    { title: 'Alex privat' },
  );
  await page.goto(
    system.url + '/workspaces/' + alex.personalWorkspaceId + '/tasks',
  );
  await expect(
    page.getByRole('article', { name: 'Alex privat', exact: true }),
  ).toBeVisible();
  await login(page, system.url, 'returnbea@example.test');
  const arrival = await context.newPage();
  const path =
    '/workspaces/' +
    bea.personalWorkspaceId +
    '/tasks?project=' +
    project.id +
    '&goal=' +
    goal.id;
  await arrival.goto(system.url + path + '&auth=changed');
  await expect(arrival).toHaveURL(system.url + path);
  await expect(
    arrival.getByRole('article', { name: 'Matchande uppgift', exact: true }),
  ).toBeVisible();
  await expect(
    arrival.getByRole('article', { name: 'Utanför filtret', exact: true }),
  ).toHaveCount(0);
  await expect(arrival.getByRole('alert')).toHaveCount(0);
  await expect(
    page.getByRole('article', { name: 'Alex privat', exact: true }),
  ).toHaveCount(0);
  await arrival.close();
});
test('keeps a drafted project when another group member archives it and requires an explicit choice', async ({
  page,
  browser,
  system,
}) => {
  const context = await browser.newContext(),
    owner = await context.newPage();
  try {
    await login(page, system.url, 'draftmember@example.test');
    await login(owner, system.url, 'draftowner@example.test');
    const group = await command(owner, system.url, '/api/groups', {
      name: 'Delade val',
    });
    const invite = await command(
      owner,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'draftmember@example.test' },
    );
    await command(
      page,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const w = (
        await (
          await owner.request.get(system.url + '/api/groups/' + group.id)
        ).json()
      ).workspaceId,
      p = '/api/workspaces/' + w;
    const project = await command(owner, system.url, p + '/projects', {
      title: 'Gemensamt projekt',
    });
    await page.goto(system.url + '/workspaces/' + w + '/tasks');
    await page.getByRole('button', { name: 'Ny uppgift', exact: true }).click();
    await page.getByLabel('Uppgiftens namn').fill('Eget utkast');
    await page.getByLabel('Projekt', { exact: true }).selectOption(project.id);
    await command(owner, system.url, p + '/projects/' + project.id + '/edit', {
      ...project,
      archived: true,
      expectedVersion: project.version,
    });
    const read = page.waitForResponse('**' + p + '/everyday/view');
    await page.evaluate(() => {
      dispatchEvent(new Event('offline'));
      dispatchEvent(new Event('online'));
    });
    await read;
    const choice = page.getByLabel('Projekt', { exact: true });
    await expect(choice).toBeVisible();
    await expect(choice).toHaveValue(project.id);
    await expect(choice).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Spara uppgift' }).click();
    expect(
      (await (await owner.request.get(system.url + p + '/tasks')).json()).tasks,
    ).toHaveLength(0);
    await choice.selectOption('');
    await page.getByRole('button', { name: 'Spara uppgift' }).click();
    await expect(
      page.getByRole('article', { name: 'Eget utkast', exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test('overview checklist captures, edits and checks items without changing the other workspace', async ({
  page,
  system,
}, info) => {
  const base = system.url;
  const u = await login(page, base, 'alex@example.test');
  const g = await command(page, base, '/api/groups', { name: 'Hemma' });
  const { workspaceId } = await (
    await page.request.get(base + '/api/groups/' + g.id)
  ).json();
  const root = '/api/workspaces/' + u.personalWorkspaceId;
  const project = await command(page, base, root + '/projects', {
    title: 'Vår resa',
  });
  await command(page, base, root + '/tasks', {
    title: 'Packa',
    projectId: project.id,
    description: 'Ta med solskydd',
    dueDate: '2020-01-01',
    status: 'in_progress',
    checklist: [
      { id: '00000000-0000-4000-8000-000000000001', text: 'Pass', done: false },
    ],
  });
  await command(page, base, root + '/tasks', {
    title: 'Vilande',
    status: 'paused',
  });
  const hidden = await command(page, base, root + '/tasks', {
    title: 'Arkiverad',
  });
  await command(page, base, root + '/tasks/' + hidden.id + '/edit', {
    ...hidden,
    archived: true,
    expectedVersion: hidden.version,
  });
  await page.goto(base + '/overview');
  const list = page.getByRole('region', { name: 'Checklista', exact: true });
  await expect(list).toBeVisible();
  const task = list.getByRole('checkbox', { name: 'Packa', exact: true });
  await expect(task).toBeVisible();
  await expect(list).not.toContainText('Vilande');
  await expect(list).not.toContainText('Arkiverad');
  await expect(list).toContainText('Datumet har passerat');
  await list.getByRole('button', { name: 'Detaljer för Packa' }).click();
  await expect(list).toContainText('Ta med solskydd');
  const entry = list.getByRole('checkbox', { name: 'Pass', exact: true });
  await entry.check();
  await expect(entry).toBeChecked();
  await expect(task).not.toBeChecked();
  await list.getByRole('button', { name: 'Redigera uppgift' }).click();
  await list.getByLabel('Beskrivning').fill('Solskydd och hatt');
  await list.getByRole('button', { name: 'Spara uppgift' }).click();
  await expect(
    list.getByText('Solskydd och hatt', { exact: true }),
  ).toBeVisible();
  await task.press('Space');
  await expect(task).toBeChecked();
  await expect(page.getByText(/1 av 1 uppgifter klara/)).toBeVisible();
  await task.press('Space');
  await expect(task).not.toBeChecked();
  await expect(page.getByText(/0 av 1 uppgifter klara/)).toBeVisible();
  const tasks = async (path: string) =>
    (await (await page.request.get(base + path + '/tasks')).json()).tasks;
  expect(
    (await tasks(root)).find((t: { title: string }) => t.title === 'Packa'),
  ).toMatchObject({
    status: 'in_progress',
    description: 'Solskydd och hatt',
    projectId: project.id,
    checklist: [{ text: 'Pass', done: true }],
  });
  await list.getByLabel('Ny uppgift').fill('Köpa bok');
  await list.getByLabel('Ny uppgift').press('Enter');
  await expect(list.getByRole('checkbox', { name: 'Köpa bok' })).toBeVisible();
  await list.getByLabel('Lista för').selectOption(workspaceId);
  await expect(list).not.toContainText('Packa');
  await expect(list).toContainText('Alla i gruppen');
  await list.getByLabel('Ny uppgift').fill('Boka boende');
  await list.getByRole('button', { name: 'Lägg till', exact: true }).click();
  const shared = list.getByRole('checkbox', { name: 'Boka boende' });
  await shared.check();
  await expect(shared).toBeChecked();
  await page.goto(base + '/overview/' + workspaceId);
  await expect(list.getByLabel('Ny uppgift')).toBeVisible();
  await expect(list).not.toContainText('Köpa bok');
  await list.getByRole('button', { name: /Visa klara/ }).click();
  await expect(shared).toBeChecked();
  await shared.uncheck();
  await expect(shared).not.toBeChecked();
  await page.reload();
  await expect(shared).not.toBeChecked();
  await expect(list.getByLabel('Lista för')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await list.screenshot({ path: info.outputPath('list.png') });
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test('overview checklist expands and recovers from another editor without overwriting', async ({
  page,
  system,
}) => {
  const base = system.url;
  const user = await login(page, base, 'items@example.test');
  const path = '/api/workspaces/' + user.personalWorkspaceId + '/tasks';
  const task = await command(page, base, path, {
    title: 'Prioriterad',
    priority: 'high',
  });
  await command(page, base, path, {
    title: 'Tidigare klar',
    status: 'completed',
  });
  for (let i = 0; i < 6; i++)
    await command(page, base, path, { title: 'A' + i });
  await page.goto(base + '/overview');
  const list = page.getByRole('region', { name: 'Checklista', exact: true });
  await expect(list.getByRole('checkbox')).toHaveCount(5);
  await expect(list.getByRole('checkbox').first()).toHaveAccessibleName(
    'Prioriterad',
  );
  await list.getByRole('button', { name: /Visa klara/ }).click();
  await expect(
    list.getByRole('checkbox', { name: 'Tidigare klar' }),
  ).toBeChecked();
  await list.getByRole('button', { name: 'Dölj klara' }).click();
  await expect(list.getByRole('checkbox')).toHaveCount(5);
  await list.getByRole('button', { name: /Visa alla 7/ }).click();
  await expect(list.getByRole('checkbox')).toHaveCount(7);
  await command(page, base, path + '/' + task.id + '/edit', {
    ...task,
    title: 'Ändrad i annan flik',
    expectedVersion: task.version,
  });
  const box = list.getByRole('checkbox', { name: 'Prioriterad' });
  await box.press('Space');
  await expect(list.getByRole('alert')).toContainText('ändrats');
  await expect(box).not.toBeChecked();
  await list.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(
    list.getByRole('checkbox', { name: 'Ändrad i annan flik' }),
  ).not.toBeChecked();
  await expect(list).not.toContainText('Prioriterad');
  const current = list.getByRole('checkbox', { name: 'Ändrad i annan flik' });
  await current.check();
  await expect(
    list.getByRole('button', { name: 'Visa klara (2)' }),
  ).toBeVisible();
  await list.getByRole('button', { name: /Visa klara/ }).click();
  await list.getByRole('button', { name: 'Dölj klara' }).click();
  await expect(current).toHaveCount(0);
  await page.route('**' + path + '/*/edit', (r) => r.abort(), { times: 1 });
  const another = list.getByRole('checkbox', { name: 'A0' });
  await another.press('Space');
  await expect(list.getByRole('alert')).toContainText('inte att spara');
  await expect(another).not.toBeChecked();
});
