import { expect, it } from 'vitest';
import { helpFor } from './page-help';

it('selects guidance for each module and distinguishes nested pages and wheel modes', () => {
  const cases = [
    ['responsibilities', 'Ansvarsområden'],
    ['family', 'Familjen'],
    ['relationship', 'Vår relation'],
    ['check-ins', 'Mående & behov'],
    ['tasks', 'Uppgifter'],
    ['projects', 'Projekt'],
    ['projects/id', 'Projekt'],
    ['calendar?date=2026-12-22', 'Kalender'],
    ['week', 'Veckoplanering'],
    ['week/2026-12-21', 'Veckoplanering'],
    ['reminders', 'Påminnelser'],
    ['recurrence', 'Återkommande'],
    ['food', 'Mat & inköp'],
    ['food/week/2026-12-21', 'Mat för veckan'],
    ['food/shopping', 'Inköpslista'],
    ['compass', 'Livskompassen'],
    ['compass?exercises=1', 'Övningar'],
    ['wheel', 'Livshjulet'],
    ['wheel?view=partner', 'Partnerns delade livshjul'],
    ['wheel?view=compare', 'Jämför våra livshjul'],
    ['year/2026', 'Årshjulet'],
    ['goals', 'Mål'],
    ['shared', 'Delade reflektioner'],
    ['finance', 'Ekonomi'],
    ['finance/planning', 'Sparande och utgifter'],
    ['finance/scenarios', 'Kapitalscenarier'],
  ] as const;
  for (const [path, title] of cases) {
    const url = new URL('/workspaces/group/' + path, 'https://example.test');
    expect(helpFor(url.pathname, url.search, 'group')?.title, path).toBe(title);
  }
  expect(
    helpFor('/workspaces/id/wheel', '?view=partner', 'personal')?.title,
  ).toBe('Livshjulet');
  expect(helpFor('/workspaces/id/tasks', '', undefined)).toBeUndefined();
  expect(helpFor('/workspaces/id/unknown', '', 'personal')).toBeUndefined();
  expect(helpFor('/account', '')?.title).toBe('Profil och inställningar');
  expect(helpFor('/groups', '')?.title).toBe('Grupper och medlemskap');
  expect(helpFor('/overview', '')?.title).toBe('Samlad översikt');
  expect(helpFor('/overview/id', '', 'personal')?.title).toBe('Överblick');
});

it('points to a planning destination present in both personal and shared overview navigation', () => {
  for (const audience of ['personal', 'group'] as const) {
    const overview = helpFor('/overview/id', '', audience)!;
    const week = helpFor('/workspaces/id/week', '', audience)!;
    expect(overview.tip).toContain(week.title);
  }
});
