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

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function checkPage(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
}
test('resumes a private mission, records reflection, and only updates the compass after confirmation', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'alice@example.test');
  const path = '/workspaces/' + u.personalWorkspaceId + '/compass';
  await command(page, system.url, '/api' + path, {
    kind: 'mission',
    title: 'Första riktningen',
    principles: 'Bevara detta',
  });
  await page.goto(system.url + path);
  await page.getByRole('link', { name: 'Guidade övningar' }).press('Enter');
  await expect(button(page, 'Utforska livsuppdrag')).toBeVisible();
  await page.screenshot({ path: info.outputPath('exercises.png') });
  await checkPage(page);
  await button(page, 'Utforska livsuppdrag').click();
  await page.getByLabel('Vilken människa vill jag vara?').fill('Närvarande');
  await button(page, 'Spara och pausa').press('Enter');
  await expect(button(page, 'Fortsätt med livsuppdrag')).toBeVisible();
  await page.reload();
  await button(page, 'Fortsätt med livsuppdrag').click();
  await expect(page.getByLabel('Vilken människa vill jag vara?')).toHaveValue(
    'Närvarande',
  );
  await button(page, 'Nästa steg').click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Tid för varandra');
  await page
    .getByLabel('Mitt livsuppdrag', { exact: true })
    .fill('Jag lyssnar först.');
  await button(page, 'Nästa steg').click();
  await page.getByLabel('Nästa lilla steg').fill('Ring en vän');
  await button(page, 'Slutför övningen').click();
  await expect(page.getByText('Ring en vän', { exact: true })).toBeVisible();
  await expect(button(page, 'Planera nästa steg')).toBeVisible();
  const mission = async () =>
    (
      await (
        await page.request.get(
          system.url + '/api/workspaces/' + u.personalWorkspaceId + '/mission',
        )
      ).json()
    ).mission;
  expect((await mission()).title).toBe('Första riktningen');
  await button(page, 'Uppdatera livsuppdrag').click();
  await expect(
    page.getByText('Första riktningen', { exact: true }),
  ).toBeVisible();
  await button(page, 'Bekräfta ändring').click();
  await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
  expect((await mission()).title).toBe('Tid för varandra');
  await page.reload();
  await page.getByRole('button', { name: /Visa livsuppdrag/ }).click();
  await expect(page.getByText('Närvarande', { exact: true })).toBeVisible();
  await checkPage(page);
});
test('chooses values, publishes just one label, reflects as a group, revokes and creates a custom role', async ({
  page,
  browser,
  system,
}, info) => {
  const second = await browser.newPage();
  try {
    const base = system.url,
      u = await login(page, base, 'alex@example.test');
    await login(second, base, 'sam@example.test');
    const g = await command(page, base, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      page,
      base,
      '/api/groups/' + g.id + '/invitations',
      { email: 'sam@example.test' },
    );
    await command(
      second,
      base,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(base + '/api/groups/' + g.id)
    ).json();
    const link = (id: string) =>
      base + '/workspaces/' + id + '/compass?exercises=1';
    await page.goto(link(u.personalWorkspaceId));
    await button(page, 'Utforska värderingar').click();
    await button(page, 'Nyfikenhet').click();
    await page.getByLabel('Egen värdering').fill('Omtanke');
    await button(page, 'Lägg till').click();
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Extra viktig för mig').first().check();
    await page
      .getByLabel('Vad betyder det i praktiken?')
      .first()
      .fill('Privat tanke');
    await page
      .getByLabel('Vilket beteende visar det?')
      .first()
      .fill('Ställ en fråga');
    await page.screenshot({ path: info.outputPath('values.png') });
    await checkPage(page);
    await button(page, 'Nästa steg').click();
    await button(page, 'Slutför övningen').click();
    await button(page, 'Lägg till Nyfikenhet i Livskompassen').click();
    await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
    await button(page, 'Dela resultat').click();
    await page
      .getByLabel('Välj grupp', { exact: true })
      .selectOption(workspaceId);
    await page.getByLabel('Nyfikenhet', { exact: true }).check();
    await button(page, 'Förhandsvisa').click();
    const preview = page.getByRole('region', { name: 'Förhandsvisning' });
    await expect(preview).not.toContainText('Privat tanke');
    await expect(preview).not.toContainText('Omtanke');
    await button(page, 'Bekräfta och dela').click();
    await expect(page.getByText('Resultatet har delats.')).toBeVisible();
    await second.goto(link(workspaceId));
    await expect(second.getByText('Nyfikenhet', { exact: true })).toBeVisible();
    await expect(second.locator('main')).not.toContainText('Privat tanke');
    await expect(second.locator('main')).not.toContainText('Omtanke');
    await button(second, 'Utforska värderingar').click();
    const discussion = second.getByRole('region', {
      name: 'Delade värderingar',
    });
    await expect(discussion).toContainText('Nyfikenhet');
    await expect(discussion).not.toContainText('Omtanke');
    await button(second, 'Frihet').click();
    await button(second, 'Spara och pausa').click();
    await expect(button(second, 'Fortsätt med värderingar')).toBeVisible();
    await button(second, 'Fortsätt med värderingar').click();
    await button(second, 'Nästa steg').click();
    await second
      .getByLabel('Vad betyder det i praktiken?')
      .fill('Eget utrymme');
    await button(page, 'Till övningarna').click();
    await button(page, 'Återkalla delning').click();
    await expect(button(page, 'Återkalla delning')).toHaveCount(0);
    await button(second, 'Uppdatera delningar').click();
    await expect(discussion).toHaveCount(0);
    await expect(second.getByLabel('Vad betyder det i praktiken?')).toHaveValue(
      'Eget utrymme',
    );
    await button(second, 'Spara och pausa').click();
    await expect(button(second, 'Fortsätt med värderingar')).toBeVisible();
    await second.reload();
    await expect(button(second, 'Fortsätt med värderingar')).toBeVisible();
    await expect(second.locator('main')).not.toContainText('Nyfikenhet');
    await button(page, 'Utforska roller').click();
    await page.getByLabel('Egen roll').fill('Körledare');
    await button(page, 'Lägg till').click();
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Varför är rollen viktig?').fill('Gemenskap');
    await button(page, 'Nästa steg').click();
    await button(page, 'Slutför övningen').click();
    await button(page, 'Lägg till Körledare i Livskompassen').click();
    await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
    await page.goto(base + '/workspaces/' + u.personalWorkspaceId + '/compass');
    await expect(
      page.getByRole('article', { name: 'Körledare' }),
    ).toContainText('Gemenskap');
    await expect(
      page.getByRole('article', { name: 'Nyfikenhet' }),
    ).toContainText('Ställ en fråga');
  } finally {
    await second.close();
  }
});

test('keeps unsaved answers on a stale draft and offers an explicit reload', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'resume@example.test');
  const root =
    system.url +
    '/workspaces/' +
    u.personalWorkspaceId +
    '/compass?exercises=1';
  const other = await page.context().newPage();
  try {
    await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
    await page.getByRole('link', { name: 'Guidade övningar' }).click();
    await expect(page).toHaveURL(root);
    await button(page, 'Utforska roller').click();
    await button(page, 'Vän').click();
    await button(page, 'Nästa steg').click();
    await button(page, 'Spara och pausa').click();
    await button(page, 'Fortsätt med roller').click();
    await other.goto(root);
    await button(other, 'Fortsätt med roller').click();
    const label = 'Varför är rollen viktig?';
    await other.getByLabel(label).fill('Svar två');
    await page.getByLabel(label).fill('Svar ett');
    await button(page, 'Spara och pausa').click();
    await expect(button(page, 'Fortsätt med roller')).toBeVisible();
    await button(other, 'Spara och pausa').click();
    await expect(other.getByRole('alert')).toContainText(
      'Utkastet har ändrats',
    );
    await expect(other.getByLabel(label)).toHaveValue('Svar två');
    await button(other, 'Läs in sparade svar').click();
    await button(other, 'Fortsätt med roller').click();
    await expect(other.getByLabel(label)).toHaveValue('Svar ett');
  } finally {
    await other.close();
  }
});

test('starts from the first screen, explains steps, resumes a time estimate and keeps the chosen wheel rating', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'time@example.test');
  const root = '/workspaces/' + u.personalWorkspaceId;
  const area = await command(page, system.url, '/api' + root + '/compass', {
    kind: 'area',
    title: 'Vila',
  });
  await command(page, system.url, '/api' + root + '/assessments', {
    title: 'Privat',
    assessedOn: '2026-12-01',
    entries: [
      { areaId: area.id, importance: 9, reflection: 'Dold anteckning' },
    ],
  });
  await page.goto(system.url + '/overview');
  const link = page.getByRole('link', {
    name: 'Guidade övningar',
    exact: true,
  });
  await expect(link).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('entry.png') });
  await link.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Guidade övningar' }),
  ).toBeVisible();
  await expect(button(page, 'Utforska tidskollen')).toBeInViewport();
  await button(page, 'Utforska tidskollen').click();
  const guide = page.getByRole('list', { name: 'Övningens tre steg' });
  await expect(guide.getByRole('listitem')).toHaveCount(3);
  await expect(guide.locator('[aria-current=step]')).toContainText(
    'Välj områden',
  );
  await expect(page.locator('main')).not.toContainText('Dold anteckning');
  await button(page, 'Vila').click();
  await button(page, 'Nästa steg').click();
  await expect(guide.locator('[aria-current=step]')).toContainText(
    'Jämför timmar',
  );
  await page.getByLabel('Timmar per vecka nu').fill('169');
  await button(page, 'Spara och pausa').click();
  await expect(page.getByRole('alert')).toContainText('168');
  await expect(page.getByLabel('Timmar per vecka nu')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(page.getByLabel('Timmar per vecka nu')).toBeFocused();
  await expect(
    page.getByLabel('Timmar per vecka nu'),
  ).toHaveAccessibleDescription(/168/);
  await page.getByLabel('Timmar per vecka nu').fill('1,5');
  await page.getByLabel('Önskade timmar per vecka').fill('3');
  await page.getByLabel('Vad kan få mindre tid?').fill('Mindre skärmtid');
  await button(page, 'Spara och pausa').click();
  await expect(button(page, 'Fortsätt med tidskollen')).toBeVisible();
  await page.reload();
  await button(page, 'Fortsätt med tidskollen').click();
  await expect(
    page.getByText('Tidskollen · Bara du', { exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('Timmar per vecka nu')).toHaveValue('1,5');
  await button(page, 'Nästa steg').click();
  await expect(guide.locator('[aria-current=step]')).toContainText(
    'Välj ett försök',
  );
  await expect(page.locator('main')).toContainText('9 av 10');
  await page.screenshot({ path: info.outputPath('time.png') });
  await checkPage(page);
  await button(page, 'Slutför övningen').click();
  await expect(button(page, 'Till övningarna')).toBeVisible();
  await expect(page.locator('main')).toContainText('Mindre skärmtid');
  await expect(page.locator('main')).toContainText('1,5 h');
  await expect(page.locator('main')).toContainText('9 av 10');
  await expect(
    page.getByRole('button', { name: /Lägg till .* i Livskompassen/ }),
  ).toHaveCount(0);
});
test('distinguishes energy, ordinary days and shared future horizons, then imports only the chosen idea into planning', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'future@example.test');
  const group = await command(page, system.url, '/api/groups', { name: 'Vi' });
  const { workspaceId } = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  const root = system.url + '/workspaces/' + workspaceId;
  await page.goto(root + '/compass?exercises=1');
  for (const [kind, choice, prompt, answer] of [
    ['energikollen', 'Promenad', 'Vad vill ni ha mer av?', 'Tid utomhus'],
    ['en bra vardag', 'Helg', 'Hur vill ni få tid för vila?', 'Ledig söndag'],
    [
      'framtidsbilden',
      'Om 5 år',
      'Önskan att ta med i planeringen',
      'Bo nära skogen',
    ],
  ] as const) {
    await button(page, 'Utforska ' + kind).click();
    await button(page, choice).click();
    await button(page, 'Nästa steg').click();
    await expect(page.getByText(/ · Hela gruppen$/)).toBeInViewport({
      ratio: 1,
    });
    await page.getByLabel(prompt).fill(answer);
    await button(page, 'Nästa steg').click();
    await button(page, 'Slutför övningen').click();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
    await button(page, 'Till övningarna').click();
  }
  await page.goto(root + '/goals');
  await button(page, 'Nytt mål').click();
  await button(page, 'Hämta från framtidsbild').click();
  await button(page, 'Om 5 år · Bo nära skogen').click();
  await expect(page.getByLabel('Målets namn')).toHaveValue('Bo nära skogen');
  await page.goto(root + '/year/2027');
  await button(page, 'Skapa årsplan').click();
  await page.getByLabel('Vision för året').fill('Redan skrivet');
  await button(page, 'Hämta från framtidsbild').click();
  await button(page, 'Om 5 år · Bo nära skogen').click();
  await expect(page.getByLabel('Vision för året')).toHaveValue(
    'Redan skrivet\nBo nära skogen',
  );
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/goals',
  );
  await button(page, 'Nytt mål').click();
  await button(page, 'Hämta från framtidsbild').click();
  await expect(page.locator('main')).toContainText('Inga önskningar');
  await expect(page.locator('main')).not.toContainText('Bo nära skogen');
});

test('compass conversation lets two members agree on one priority before choosing a mission and goal', async ({
  page,
  browser,
  system,
}, info) => {
  const partner = await browser.newPage();
  try {
    const base = system.url;
    const user = await login(page, base, 'alex@example.test');
    await login(partner, base, 'sam@example.test');
    const group = await command(page, base, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      page,
      base,
      '/api/groups/' + group.id + '/invitations',
      { email: 'sam@example.test' },
    );
    await command(
      partner,
      base,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(base + '/api/groups/' + group.id)
    ).json();
    const root = '/workspaces/' + workspaceId;
    const read = async (path: string) =>
      (await page.request.get(base + '/api' + root + path)).json();
    await page.goto(base + '/overview');
    await page
      .getByRole('link', { name: 'Planera tillsammans med Hemma' })
      .press('Enter');
    await expect(
      page.getByText('Hela gruppen · Hemma', { exact: true }),
    ).toBeInViewport();
    await expect(button(page, 'Starta framtidssamtalet')).toBeInViewport();
    await button(page, 'Starta framtidssamtalet').click();
    await expect(page.getByText('Dröm var för sig')).toBeVisible();
    await page
      .getByLabel('Vad längtar vi båda efter?')
      .fill('En ledig dag nära havet');
    await button(page, 'Nästa steg').click();
    await expect(
      page.getByText('En ledig dag nära havet', { exact: true }),
    ).toBeVisible();
    await button(page, 'Nästa steg').click();
    await expect(page.getByRole('alert')).toContainText('rubrik');
    await page.getByLabel('Rubrik', { exact: true }).fill('Tid för oss');
    await page
      .getByLabel('Vårt livsuppdrag', { exact: true })
      .fill('Vi ger varandra tid.');
    await button(page, 'Spara och pausa').click();
    await expect(button(page, 'Fortsätt framtidssamtalet')).toBeVisible();
    await partner.goto(base + root + '/compass?exercises=1');
    await button(partner, 'Fortsätt framtidssamtalet').click();
    await expect(partner.getByLabel('Rubrik', { exact: true })).toHaveValue(
      'Tid för oss',
    );
    await button(partner, 'Nästa steg').click();
    await expect(
      partner.getByText('Vårt framtidssamtal · Hela gruppen · Hemma'),
    ).toBeVisible();
    await partner
      .getByLabel('Vår viktigaste prioritering')
      .fill('En ledig söndag i månaden');
    await partner.getByLabel('Vad kan vänta?').fill('Renoveringen');
    await partner
      .getByLabel('Vem gör vad och när?')
      .fill('Vi väljer datum på fredag');
    await partner.getByLabel('När följer vi upp?').fill('Om en månad');
    await button(partner, 'Slutför övningen').click();
    await expect(
      partner.getByText('Renoveringen', { exact: true }),
    ).toBeVisible();
    await expect(
      partner.getByText('Om en månad', { exact: true }),
    ).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: /Visa framtidssamtal/ }).click();
    await page.screenshot({ path: info.outputPath('conversation.png') });
    await checkPage(page);
    expect((await read('/mission')).mission).toBeNull();
    expect((await read('/goals/view')).goals).toHaveLength(0);
    await button(page, 'Lägg till Tid för oss i Livskompassen').click();
    await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
    await button(page, 'Gör prioriteringen till ett mål').click();
    await expect(page.getByLabel('Målets namn')).toHaveValue(
      'En ledig söndag i månaden',
    );
    expect((await read('/goals/view')).goals).toHaveLength(0);
    await button(page, 'Spara gemensamt mål').click();
    await expect(page.getByText('Målet är sparat i gruppen.')).toBeVisible();
    expect((await read('/mission')).mission.title).toBe('Tid för oss');
    const goals = (await read('/goals/view')).goals;
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({
      title: 'En ledig söndag i månaden',
      description: 'Vi väljer datum på fredag',
      motivation: 'Tid för oss',
    });
    await button(partner, 'Gör prioriteringen till ett mål').click();
    await expect(partner.getByRole('alert')).toContainText('finns redan');
    await expect(button(partner, 'Spara gemensamt mål')).toBeDisabled();
    await button(partner, 'Avbryt').click();
    expect((await read('/goals/view')).goals).toHaveLength(1);
    await page.goto(
      base + '/workspaces/' + user.personalWorkspaceId + '/compass?exercises=1',
    );
    await expect(button(page, 'Utforska livsuppdrag')).toBeVisible();
    await expect(page.locator('main')).not.toContainText('Tid för oss');
    await expect(page.getByText('Vårt framtidssamtal')).toHaveCount(0);
  } finally {
    await partner.close();
  }
});
test('compass conversation travel sheet works offline and exports only typed notes', async ({
  page,
  system,
}, info) => {
  const { readFile } = await import('node:fs/promises');
  const { pathToFileURL } = await import('node:url');
  await page.goto(system.url + '/kompassamtal.html');
  await expect(
    page.getByRole('heading', { name: 'Vårt framtidssamtal', level: 1 }),
  ).toBeVisible();
  const file = info.outputPath('resa.html');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Hämta för resan' }).click();
  await (await download).saveAs(file);
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(file).href);
  await expect(page).toHaveTitle('Vårt framtidssamtal · Samtid');
  await expect(page.getByRole('navigation')).toContainText('Samtid');
  await expect(page.locator('nav svg')).toBeVisible();
  await expect(page.locator('nav strong')).toHaveCSS(
    'font-family',
    /sans-serif/,
  );
  await page.getByLabel('Vår viktigaste prioritering').fill('En dag vid havet');
  await page.getByLabel('Vem gör vad och när?').fill('Boka tåget');
  await checkPage(page);
  const answers = page.waitForEvent('download');
  await button(page, 'Spara svar som textfil').click();
  const text = await readFile(await (await answers).path(), 'utf8');
  expect(text).toContain('Vårt framtidssamtal');
  expect(text).toContain('En dag vid havet');
  expect(text).toContain('Boka tåget');
  await page.reload();
  await expect(page.getByLabel('Vår viktigaste prioritering')).toHaveValue('');
});
