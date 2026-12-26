// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { AgreedPlan } from './agreement';

afterEach(cleanup);
it('orders the confirmed agenda, shows a clock change and keeps task ownership separate', () => {
  render(
    <AgreedPlan
      plan={{
        schemaVersion: 1,
        week: '2026-10-19',
        timeZone: 'Europe/Stockholm',
        priorities: [],
        focus: 'Skydda kvällen',
        notes: {},
        recovery: '',
        trip: null,
        groceries: [],
        dinners: Array(7).fill(null),
        tasks: [
          {
            title: 'Handla',
            plannedDate: '2026-10-22',
            assigneeName: 'Alex',
            status: 'planned',
          },
        ],
        events: [
          {
            title: 'Vintertid',
            start: '2026-10-25T02:30+02:00',
            end: '2026-10-25T02:45+01:00',
          },
          {
            title: 'Läsa',
            start: '2026-10-20T15:00+02:00',
            end: '2026-10-20T16:30+02:00',
          },
          { title: 'Utflykt', start: '2026-10-19', end: '2026-10-19' },
        ],
      }}
    />,
  );
  const items = screen.getAllByRole('listitem').map((n) => n.textContent);
  expect(items[0]).toContain('Utflykt');
  expect(items[1]).toContain('tisdag 20 oktober · 15:00–16:30');
  expect(items[2]).toContain('02:30 UTC+02:00');
  expect(items[2]).toContain('02:45 UTC+01:00');
  expect(screen.getByText('Ansvar').closest('section')).not.toBe(
    screen.getByText('Veckans kalender').closest('section'),
  );
  expect(screen.getByText('Ansvar').closest('section')?.textContent).toContain(
    'torsdag 22 oktober',
  );
});
