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

test('plans independent years with qualitative, numeric and milestone goals and keeps conflicting drafts', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'annual@example.test');
  const root = '/workspaces/' + user.personalWorkspaceId;
  await page.goto(system.url + root + '/year/2027');
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2027', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Skapa årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Ett lugnare år');
  await page.getByLabel('Vision för året').fill('Tid för det viktiga');
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Ett lugnare år', exact: true }),
  ).toBeVisible();
  // A click is not a committed goal link; expose the original setup race.
  await page.route('**/plans/2027/goals', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  for (const [type, title] of [
    ['qualitative', 'Mer närvaro'],
    ['numeric', 'Mindre restid'],
    ['milestone', 'Bygga tillsammans'],
  ]) {
    await page.getByRole('button', { name: 'Nytt mål' }).click();
    await page.getByLabel('Måltyp').selectOption(type!);
    await page.getByLabel('Målets namn').fill(title!);
    if (type === 'numeric') {
      await page.getByLabel('Utgångsvärde').fill('100');
      await page.getByLabel('Nuvarande värde').fill('75,5');
      await page.getByLabel('Målvärde', { exact: true }).fill('50');
      await page.getByLabel('Enhet').fill('minuter');
    }
    await page.getByRole('button', { name: 'Spara mål' }).click();
    await expect(
      page.getByRole('article', { name: title!, exact: true }),
    ).toBeVisible();
    await page
      .getByRole('article', { name: title!, exact: true })
      .getByRole('button', { name: 'Koppla till året' })
      .click();
    await expect(
      page
        .getByRole('article', { name: title!, exact: true })
        .getByRole('button', { name: 'Ta bort från året', exact: true }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole('article', { name: 'Mindre restid', exact: true }),
  ).toContainText('49 %');
  await page.getByRole('button', { name: 'Redigera årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Mitt utkast');
  const endpoint =
    '/api/workspaces/' + user.personalWorkspaceId + '/plans/2027';
  const fresh = (await (await page.request.get(system.url + endpoint)).json())
    .plan;
  await command(page, system.url, endpoint + '/edit', {
    ...fresh,
    theme: 'En annan flik',
    expectedVersion: fresh.version,
  });
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await expect(page.getByLabel('Årets tema', { exact: true })).toHaveValue(
    'Mitt utkast',
  );
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(page.getByLabel('Årets tema', { exact: true })).toHaveValue(
    'En annan flik',
  );
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await page.getByLabel('Välj år').fill('2028');
  await page.getByRole('button', { name: 'Visa år', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2028', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('En annan flik', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Skapa årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Nytt år');
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Nytt år', exact: true }),
  ).toBeVisible();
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
      path: info.outputPath('annual-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  await page.goto(system.url + '/overview/' + user.personalWorkspaceId);
  await expect(
    page.getByRole('link', { name: 'Årsplan 2028 · Nytt år', exact: true }),
  ).toBeVisible();
});

test('navigates the year wheel and timeline, completes, reopens and pauses milestones', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'milestone@example.test');
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
  );
  await page.getByRole('button', { name: 'Skapa årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Vårt år');
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await page.getByRole('button', { name: 'Ny milstolpe' }).click();
  await page.getByLabel('Milstolpens namn').fill('Ledig helg');
  await page.getByLabel('Önskat resultat').fill('Tid tillsammans');
  await page.getByLabel('Måldatum').fill('2027-03-15');
  await page.getByRole('button', { name: 'Spara milstolpe' }).click();
  const timeline = page.getByRole('region', { name: 'Tidslinje' }),
    card = timeline.getByRole('article', { name: 'Ledig helg', exact: true });
  await expect(card).toContainText('Tid tillsammans');
  const march = page.getByRole('button', {
    name: 'Mars: 1 milstolpar',
    exact: true,
  });
  await march.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('region', { name: 'Mars — milstolpar' }),
  ).toContainText('Ledig helg');
  await expect(march).toHaveAttribute('aria-pressed', 'true');
  const buttons = await page
    .getByRole('navigation', { name: 'Årshjul', exact: true })
    .getByRole('button')
    .all();
  const boxes = await Promise.all(buttons.map((b) => b.boundingBox()));
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!,
        b = boxes[j]!;
      expect(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      ).toBe(true);
    }

  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'April: 0 milstolpar', exact: true }),
  ).toBeFocused();
  await card.getByRole('button', { name: 'Redigera milstolpe' }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('completed');
  await page.getByRole('button', { name: 'Spara milstolpe' }).click();
  await expect(
    page.getByRole('status', { name: 'Årets milstolpar' }),
  ).toContainText('1 av 1');
  await card.getByRole('button', { name: 'Redigera milstolpe' }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('in_progress');
  await page.getByRole('button', { name: 'Spara milstolpe' }).click();
  await expect(
    page.getByRole('status', { name: 'Årets milstolpar' }),
  ).toContainText('0 av 1');
  await card.getByRole('button', { name: 'Redigera milstolpe' }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('paused');
  await page.getByRole('button', { name: 'Spara milstolpe' }).click();
  await expect(
    page.getByRole('status', { name: 'Årets milstolpar' }),
  ).toContainText('1 pausade');
  await expect(
    page.getByRole('status', { name: 'Årets milstolpar' }),
  ).toContainText('Ingen procentsats');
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
      path: info.outputPath('milestones-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});

test('two people record a shared Q1 review, preserve it after edits and keep private years separate', async ({
  page,
  browser,
  system,
}, info) => {
  const other = await browser.newContext(),
    bea = await other.newPage();
  try {
    const alex = await login(page, system.url, 'alex@example.test');
    await login(bea, system.url, 'bea@example.test');
    const group = await command(page, system.url, '/api/groups', {
      name: 'Vårt gemensamma år',
    });
    const invitation = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'bea@example.test' },
    );
    await command(
      bea,
      system.url,
      '/api/invitations/' +
        new URL(invitation.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const workspace = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
    const route = '/workspaces/' + workspace + '/year/2026';
    await page.goto(system.url + route);
    await page.getByRole('button', { name: 'Skapa årsplan' }).click();
    await page
      .getByLabel('Årets tema', { exact: true })
      .fill('Tid tillsammans');
    await page.getByRole('button', { name: 'Spara årsplan' }).click();
    await page.getByRole('button', { name: 'Ny milstolpe' }).click();
    await page.getByLabel('Milstolpens namn').fill('Vår gemensamma helg');
    await page.getByLabel('Måldatum').fill('2026-03-15');
    await page
      .getByLabel('Ansvarig', { exact: true })
      .selectOption({ label: 'bea' });
    await page.getByLabel('Status', { exact: true }).selectOption('completed');
    await page.getByRole('button', { name: 'Spara milstolpe' }).click();
    const reviews = page.getByRole('region', {
      name: 'Uppföljningar',
      exact: true,
    });
    await reviews.getByLabel('Periodtyp').selectOption('quarterly');
    await reviews.getByLabel('Period', { exact: true }).selectOption('1');
    await reviews.getByRole('button', { name: 'Skriv min reflektion' }).click();
    await reviews.getByLabel('Min reflektion').fill('Alex vill behålla lugnet');
    await reviews.getByRole('button', { name: 'Spara min reflektion' }).click();
    await bea.goto(system.url + route);
    const bReviews = bea.getByRole('region', {
      name: 'Uppföljningar',
      exact: true,
    });
    await bReviews.getByLabel('Periodtyp').selectOption('quarterly');
    await bReviews
      .getByRole('button', { name: 'Skriv min reflektion' })
      .click();
    await bReviews.getByLabel('Min reflektion').fill('Bea uppskattar tiden');
    await bReviews
      .getByRole('button', { name: 'Spara min reflektion' })
      .click();
    await expect(
      bReviews.getByRole('button', { name: 'Skriv min reflektion' }),
    ).toBeVisible();
    await page.reload();
    await reviews.getByLabel('Periodtyp').selectOption('quarterly');
    await reviews
      .getByRole('button', { name: 'Ny uppföljning', exact: true })
      .click();
    await reviews.getByLabel('Slutsats').fill('Ett värdefullt första kvartal');
    await reviews.getByLabel('Nästa steg').fill('Fler lediga helger');
    await reviews
      .getByRole('button', { name: 'Spara uppföljning', exact: true })
      .click();
    const snapshot = reviews.getByRole('region', {
      name: 'Sparad uppföljning',
      exact: true,
    });
    await expect(snapshot).toContainText('2026-01-01');
    await expect(snapshot).toContainText('2026-03-31');
    await expect(snapshot).toContainText('Alex vill behålla lugnet');
    await expect(snapshot).toContainText('Bea uppskattar tiden');
    await expect(snapshot).toContainText('Vår gemensamma helg');
    const endpoint = '/api/workspaces/' + workspace + '/plans/2026',
      saved = (
        await (
          await page.request.get(system.url + endpoint + '/reviews')
        ).json()
      ).reviews[0];
    const plan = (await (await page.request.get(system.url + endpoint)).json())
      .plan;
    await command(page, system.url, endpoint + '/edit', {
      ...plan,
      theme: 'Senare riktning',
      expectedVersion: plan.version,
    });
    await page.reload();
    await expect(snapshot).toContainText('Tid tillsammans');
    await expect(snapshot).not.toContainText('Senare riktning');
    await reviews.getByLabel('Periodtyp').selectOption('quarterly');
    await reviews
      .getByRole('button', { name: 'Ny uppföljning', exact: true })
      .click();
    await reviews.getByLabel('Slutsats').fill('Korrigerad uppföljning');
    await reviews
      .getByRole('button', { name: 'Spara uppföljning', exact: true })
      .click();
    await expect(snapshot).toContainText('Senare riktning');
    await reviews.getByLabel('Jämför med uppföljning').selectOption(saved.id);
    await expect(
      reviews.getByRole('region', { name: 'Jämförelse', exact: true }),
    ).toContainText('Tid tillsammans');
    expect(
      (
        await (
          await page.request.get(system.url + endpoint + '/reviews')
        ).json()
      ).reviews.find((x: { id: string }) => x.id === saved.id),
    ).toEqual(saved);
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
        path: info.outputPath('reviews-' + colorScheme + '.png'),
        fullPage: true,
      });
    }
    await page.getByLabel('Välj år').fill('2027');
    await page.getByRole('button', { name: 'Visa år', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Årsplan 2027', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Ett värdefullt första kvartal', { exact: true }),
    ).toHaveCount(0);
    await page.goto(
      system.url + '/workspaces/' + alex.personalWorkspaceId + '/year/2026',
    );
    await expect(
      page.getByRole('button', { name: 'Skapa årsplan' }),
    ).toBeVisible();
    await expect(
      page.getByText('Tid tillsammans', { exact: true }),
    ).toHaveCount(0);
    expect(
      (
        await bea.request.get(
          system.url +
            '/api/workspaces/' +
            alex.personalWorkspaceId +
            '/plans/2026',
        )
      ).status(),
    ).toBe(404);
  } finally {
    await other.close();
  }
});

test('discards year drafts and ignores a delayed old-year response after navigation', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'years@example.test'),
    root = '/api/workspaces/' + user.personalWorkspaceId;
  const input = (theme: string) => ({
    timeZone: 'Europe/Stockholm',
    vision: '',
    theme,
    priorities: '',
    more: '',
    less: '',
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      theme: '',
      priorities: '',
    })),
  });
  await command(
    page,
    system.url,
    root + '/plans/2027',
    input('Gammalt års innehåll'),
  );
  await command(
    page,
    system.url,
    root + '/plans/2028',
    input('Nästa års riktning'),
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
  );
  await page.getByRole('button', { name: 'Redigera årsplan' }).click();
  await page
    .getByLabel('Årets tema', { exact: true })
    .fill('Opublicerat utkast');
  await page.getByLabel('Välj år').fill('2028');
  await page.getByRole('button', { name: 'Visa år', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Nästa års riktning', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Årets tema', { exact: true })).toHaveCount(0);
  let release!: () => void, started!: () => void;
  const held = new Promise<void>((r) => (release = r)),
    entered = new Promise<void>((r) => (started = r));
  await page.route('**' + root + '/plans/2027/view', async (route) => {
    const response = await route.fetch();
    started();
    await held;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.goBack();
  await entered;
  await page.getByRole('link', { name: 'Byt arbetsyta', exact: true }).click();
  const nextPlan = page.getByRole('link', {
    name: 'Årsplan 2028 · Nästa års riktning',
    exact: true,
  });
  const nextPath = '/workspaces/' + user.personalWorkspaceId + '/year/2028';
  try {
    await expect(nextPlan).toHaveAttribute('href', nextPath);
    // The overview can shift while its other panels load. Keep the old
    // response pending until navigation to the selected plan has committed.
    await nextPlan.press('Enter');
    await expect(page).toHaveURL(system.url + nextPath);
  } finally {
    release();
  }
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2028', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Nästa års riktning', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Gammalt års innehåll', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Årets tema', { exact: true })).toHaveCount(0);
});

const reviewPlan = (theme: string, timeZone = 'Europe/Stockholm') => ({
  timeZone,
  vision: 'Skyddad årsvision',
  theme,
  priorities: '',
  more: '',
  less: '',
  quarters: [1, 2, 3, 4].map((quarter) => ({
    quarter,
    theme: '',
    priorities: '',
  })),
});
const reviewMilestone = (title: string, date = '2027-03-15') => ({
  title,
  description: '',
  successDefinition: '',
  targetDate: date,
  areaId: null,
  goalId: null,
  assigneeId: null,
  status: 'planned',
});
for (const editor of ['milestone', 'plan'] as const)
  test(
    'clears the whole group after denied annual ' + editor + ' conflict reload',
    async ({ page, browser, system }) => {
      const context = await browser.newContext(),
        owner = await context.newPage();
      try {
        const member = await login(page, system.url, 'member@example.test');
        await login(owner, system.url, 'owner@example.test');
        const group = await command(owner, system.url, '/api/groups', {
            name: 'Hemlig årsgrupp',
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
          p = '/api/workspaces/' + w + '/plans/2027';
        const plan = await command(
          owner,
          system.url,
          p,
          reviewPlan('Hemlig årsplan'),
        );
        const milestone = await command(
          owner,
          system.url,
          p + '/milestones',
          reviewMilestone('Skyddad milstolpe'),
        );
        await page.goto(system.url + '/workspaces/' + w + '/year/2027');
        if (editor === 'milestone') {
          await page
            .getByRole('article', { name: 'Skyddad milstolpe', exact: true })
            .getByRole('button', { name: 'Redigera milstolpe' })
            .click();
          await page.getByLabel('Milstolpens namn').fill('Hemligt utkast');
          await command(
            owner,
            system.url,
            p + '/milestones/' + milestone.id + '/edit',
            { ...milestone, title: 'Ändrad etapp', expectedVersion: 1 },
          );
          await page.getByRole('button', { name: 'Spara milstolpe' }).click();
        } else {
          await page.getByRole('button', { name: 'Redigera årsplan' }).click();
          await page
            .getByLabel('Årets tema', { exact: true })
            .fill('Hemligt utkast');
          await command(owner, system.url, p + '/edit', {
            ...plan,
            theme: 'Ändrat tema',
            expectedVersion: 2,
          });
          await page.getByRole('button', { name: 'Spara årsplan' }).click();
        }
        await expect(page.getByRole('alert')).toContainText('ändrats');
        await command(
          owner,
          system.url,
          '/api/groups/' + group.id + '/members/' + member.id,
          {},
          'DELETE',
        );
        await page
          .getByRole('button', { name: 'Hämta senaste version' })
          .click();
        await expect(
          page.getByText('Skyddad årsvision', { exact: false }),
        ).toHaveCount(0);
        await expect(
          page.getByText('Hemlig årsgrupp', { exact: true }),
        ).toHaveCount(0);
        await expect(page.getByLabel('Milstolpens namn')).toHaveCount(0);
        await expect(
          page.getByLabel('Årets tema', { exact: true }),
        ).toHaveCount(0);
      } finally {
        await context.close();
      }
    },
  );
test('refreshes the visible milestone state before accepting a new review version', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'capture@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId + '/plans/2027';
  await command(page, system.url, p, reviewPlan('Uppföljningsår'));
  const row = await command(
    page,
    system.url,
    p + '/milestones',
    reviewMilestone('Etapp före uppföljning'),
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
  );
  await page
    .getByRole('button', { name: 'Ny uppföljning', exact: true })
    .click();
  await page.getByLabel('Slutsats').fill('Mitt utkast');
  await command(page, system.url, p + '/milestones/' + row.id + '/edit', {
    ...row,
    status: 'completed',
    expectedVersion: 1,
  });
  await page
    .getByRole('button', { name: 'Spara uppföljning', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(
    page.getByRole('article', { name: 'Etapp före uppföljning', exact: true }),
  ).toContainText('Klart');
  await page
    .getByRole('button', { name: 'Spara uppföljning', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Sparad uppföljning', exact: true }),
  ).toContainText('Klart');
});
test('refreshes date and overdue projection when the plan time zone crosses midnight', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'zone@example.test'),
    date = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Pacific/Honolulu',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date()),
    year = Number(date.slice(0, 4)),
    p = '/api/workspaces/' + user.personalWorkspaceId + '/plans/' + year;
  await command(
    page,
    system.url,
    p,
    reviewPlan('Tidszon', 'Pacific/Kiritimati'),
  );
  await command(
    page,
    system.url,
    p + '/milestones',
    reviewMilestone('Etapp vid midnatt', date),
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/' + year,
  );
  const card = page.getByRole('article', {
    name: 'Etapp vid midnatt',
    exact: true,
  });
  await expect(card).toContainText('Datumet har passerat');
  await page.getByRole('button', { name: 'Redigera årsplan' }).click();
  await page.getByLabel('Tidszon', { exact: true }).fill('Pacific/Honolulu');
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(
    page.getByText('Datum för beräkning: ' + date + ' · Pacific/Honolulu', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(card).not.toContainText('Datumet har passerat');
});
test('preserves a milestone draft when another milestone is archived and restored', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'draft@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId + '/plans/2027';
  await command(page, system.url, p, reviewPlan('Utkast'));
  await command(
    page,
    system.url,
    p + '/milestones',
    reviewMilestone('Etapp A'),
  );
  await command(
    page,
    system.url,
    p + '/milestones',
    reviewMilestone('Etapp B'),
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
  );
  await page
    .getByRole('article', { name: 'Etapp A', exact: true })
    .getByRole('button', { name: 'Redigera milstolpe' })
    .click();
  await page.getByLabel('Milstolpens namn').fill('Opublicerat A');
  await page
    .getByRole('article', { name: 'Etapp B', exact: true })
    .getByRole('button', { name: 'Arkivera milstolpe' })
    .click();
  await expect(page.getByLabel('Milstolpens namn')).toHaveValue(
    'Opublicerat A',
  );
  await page.getByLabel('Visa arkiverade milstolpar').check();
  await page
    .getByRole('article', { name: 'Etapp B', exact: true })
    .getByRole('button', { name: 'Återställ milstolpe' })
    .click();
  await expect(page.getByLabel('Milstolpens namn')).toHaveValue(
    'Opublicerat A',
  );
});
test('does not close a newer milestone editor when an earlier save completes late', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'late@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId + '/plans/2027';
  await command(page, system.url, p, reviewPlan('Fördröjt'));
  const a = await command(
    page,
    system.url,
    p + '/milestones',
    reviewMilestone('Etapp A'),
  );
  await command(
    page,
    system.url,
    p + '/milestones',
    reviewMilestone('Etapp B'),
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
  );
  await page
    .getByRole('article', { name: 'Etapp A', exact: true })
    .getByRole('button', { name: 'Redigera milstolpe' })
    .click();
  await page.getByLabel('Milstolpens namn').fill('Sparat A');
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    arrived = new Promise<void>((r) => (started = r));
  await page.route(
    '**' + p + '/milestones/' + a.id + '/edit',
    async (route) => {
      const response = await route.fetch();
      started();
      await gate;
      await route.fulfill({ response });
    },
  );
  await page.getByRole('button', { name: 'Spara milstolpe' }).click();
  await arrived;
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await page
    .getByRole('article', { name: 'Etapp B', exact: true })
    .getByRole('button', { name: 'Redigera milstolpe' })
    .click();
  await page.getByLabel('Milstolpens namn').fill('Opublicerat B');
  release();
  await expect(
    page.getByRole('article', { name: 'Sparat A', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Milstolpens namn')).toHaveValue(
    'Opublicerat B',
  );
});

for (const kind of ['goal', 'plan', 'contribution', 'capture'] as const)
  test(
    'retains a newer ' + kind + ' draft after a delayed earlier save',
    async ({ page, system }) => {
      const user = await login(page, system.url, kind + 'draft@example.test'),
        root = '/api/workspaces/' + user.personalWorkspaceId,
        p = root + '/plans/2027';
      await command(page, system.url, p, reviewPlan('Riktning'));
      const goal =
        kind === 'goal'
          ? await command(page, system.url, root + '/goals', {
              type: 'qualitative',
              title: 'Mål',
              description: '',
              motivation: '',
              progressNote: '',
              areaId: null,
              status: 'planned',
              baseline: null,
              current: null,
              target: null,
              unit: '',
            })
          : null;
      await page.goto(
        system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
      );
      const open = {
          goal: 'Redigera mål',
          plan: 'Redigera årsplan',
          contribution: 'Skriv min reflektion',
          capture: 'Ny uppföljning',
        }[kind],
        save = {
          goal: 'Spara mål',
          plan: 'Spara årsplan',
          contribution: 'Spara min reflektion',
          capture: 'Spara uppföljning',
        }[kind],
        field = {
          goal: 'Målets namn',
          plan: 'Årets tema',
          contribution: 'Min reflektion',
          capture: 'Slutsats',
        }[kind],
        path =
          kind === 'goal'
            ? root + '/goals/' + goal.id + '/edit'
            : p +
              (kind === 'plan'
                ? '/edit'
                : kind === 'contribution'
                  ? '/contributions'
                  : '/reviews');
      await page.getByRole('button', { name: open, exact: true }).click();
      await page.getByLabel(field, { exact: true }).fill('Tidigare sparning');
      let release!: () => void, started!: () => void;
      const gate = new Promise<void>((r) => (release = r)),
        arrived = new Promise<void>((r) => (started = r));
      await page.route('**' + path, async (route) => {
        const response = await route.fetch();
        started();
        await gate;
        await route.fulfill({ response });
      });
      await page.getByRole('button', { name: save, exact: true }).click();
      await arrived;
      await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
      await page.getByRole('button', { name: open, exact: true }).click();
      await page.getByLabel(field, { exact: true }).fill('Nytt osparat utkast');
      const refreshed = page.waitForResponse('**' + p + '/view');
      release();
      await (await refreshed).finished();
      await expect(
        page.getByRole('heading', { name: 'Årsplan 2027', exact: true }),
      ).toBeVisible();
      await expect(page.getByLabel(field, { exact: true })).toHaveValue(
        'Nytt osparat utkast',
      );
    },
  );

test('dream journey from a private wheel to a milestone and immutable quarterly history', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'dream@example.test'),
    root = '/workspaces/' + u.personalWorkspaceId,
    base = system.url;
  const create = (path: string, data: object) =>
    command(page, base, '/api' + root + path, data);
  const area = await create('/compass', { kind: 'area', title: 'Vila' });
  const other = await create('/compass', { kind: 'area', title: 'Frisk luft' });
  const step = 'En kväll vid sjön',
    dream = 'Bo vid vattnet';
  await create('/assessments', {
    title: 'Bara mina tankar',
    assessedOn: '2026-02-02',
    entries: [
      {
        areaId: area.id,
        nextAction: step,
        reflection: 'Känslig anteckning',
        satisfaction: 5,
      },
      { areaId: other.id, satisfaction: 7 },
    ],
  });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const check = async () => {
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
  };
  await page.goto(base + root + '/dreams');
  await expect(button('Ny dröm')).toBeVisible({ timeout: 4000 });
  await button('Ny dröm').click();
  await page.getByLabel('Drömmens namn').fill(dream);
  await button('Spara dröm').click();
  await button('Gör till mål').click();
  await button('Skapa och koppla mål').click();
  await expect(button('Gör till mål')).toHaveCount(0);
  await expect(page.getByText('Kopplat mål · ' + dream)).toBeVisible();
  await check();
  await page.goto(base + root + '/year/2026');
  await button('Skapa årsplan').click();
  await page
    .getByLabel('Årets tema', { exact: true })
    .fill('Vila nära naturen');
  await button('Hämta inspiration').click();
  await page
    .getByLabel('Välj inspiration')
    .selectOption({ label: 'Vila · 2026-02-02 · ' + step });
  await page.getByLabel('Lägg till i').selectOption('priorities1');
  await button('Lägg till i utkastet').click();
  await expect(
    page.getByLabel('Kvartalets prioriteringar').first(),
  ).toHaveValue(step);
  await expect(page.locator('body')).not.toContainText('Känslig anteckning');
  await button('Spara årsplan').click();
  await button('Ny milstolpe').click();
  await button('Hämta inspiration').click();
  await page.getByLabel('Välj inspiration').selectOption({ label: dream });
  await button('Lägg till i utkastet').click();
  await expect(page.getByLabel('Milstolpens namn')).toHaveValue(dream);
  await expect(page.getByLabel('Kopplat mål')).not.toHaveValue('');
  await page.getByLabel('Måldatum', { exact: true }).fill('2026-03-24');
  await button('Spara milstolpe').click();
  await expect(button('Ny milstolpe')).toBeVisible();
  const reviews = page.getByRole('region', {
    name: 'Uppföljningar',
    exact: true,
  });
  await reviews.getByLabel('Periodtyp').selectOption('quarterly');
  await button('Ny uppföljning').click();
  await expect(reviews).toContainText(step);
  await reviews.getByLabel('Slutsats').fill('Vi kom iväg');
  await reviews.getByLabel('Nästa steg').fill('Ta med en vän');
  await button('Spara uppföljning').click();
  await expect(reviews).toContainText('Vi kom iväg');
  const path = '/plans/2026',
    plan = (await (await page.request.get(base + '/api' + root + path)).json())
      .plan;
  await create(path + '/edit', {
    ...reviewPlan('Nytt tema'),
    expectedVersion: plan.version,
  });
  await create(path + '/reviews', {
    periodType: 'annual',
    periodIndex: 1,
    expectedPlanVersion: plan.version + 1,
    conclusion: 'Året vid sjön',
    nextSteps: '',
  });
  await page.goto(base + root + '/history/2026');
  const choices = page.getByRole('checkbox', { name: /Jämför/ });
  await choices.first().check();
  await choices.last().check();
  const comparison = page.getByRole('region', {
    name: 'Jämförelse',
    exact: true,
  });
  for (const value of [
    step,
    'Nytt tema',
    'Vila nära naturen',
    'Vi kom iväg',
    'Året vid sjön',
  ])
    await expect(comparison).toContainText(value);
  await check();
  await page.getByLabel('Filtrera historik').selectOption('weekly');
  await expect(
    page.getByText('Det finns inget sparat för det här urvalet.'),
  ).toBeVisible();
  await expect(comparison).toHaveCount(0);
});
