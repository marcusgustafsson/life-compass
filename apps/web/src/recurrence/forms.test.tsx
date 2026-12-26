// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { seriesSchema } from '@kompass/contracts/recurrence';
import { everydayView } from '@kompass/contracts/everyday';
import { sessionSchema } from '@kompass/contracts/accounts';
import { SeriesForm } from './forms';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const id = '00000000-0000-4000-8000-000000000001';
const base = {
  id,
  workspaceId: id,
  generation: 1,
  version: 1,
  stoppedFrom: null,
};
const data = everydayView.parse({
  tasks: [],
  projects: [],
  goals: [],
  areas: [],
  milestones: [],
  assignees: [],
  templates: [],
  projectProgress: [],
  asOf: '2027-01-10',
  timeZone: 'UTC',
});
const props = {
  stop: false,
  data,
  asOf: '2027-01-10',
  timeZone: 'UTC',
  id,
  session: sessionSchema.parse({
    user: null,
    csrfToken: 'fictional',
    mode: 'development',
  }),
  cancel: () => {},
  submit: async () => {
    throw new Error('Unexpected submit');
  },
  saved: async () => {},
  reload: async () => {},
};
it('continues a mature weekly task cadence and retains its two-day due offset', () => {
  const series = seriesSchema.parse({
    ...base,
    kind: 'task',
    template: {
      title: 'Veckorytm',
      plannedDate: '2027-01-01',
      dueDate: '2027-01-03',
    },
    rule: { frequency: 'weekly', interval: 1, until: '2027-03-01' },
  });
  render(<SeriesForm {...props} series={series} />);
  expect(
    screen.getByLabelText('Första tillfället', { exact: true }),
  ).toHaveValue('2027-01-15');
  expect(screen.getByLabelText('Senast klart', { exact: true })).toHaveValue(
    '2027-01-17',
  );
});
it('continues a monthly numbered-day cadence without truncating the all-day span', () => {
  const series = seriesSchema.parse({
    ...base,
    kind: 'event',
    template: {
      title: 'Helgen',
      description: '',
      location: '',
      category: 'activity',
      participantIds: [],
      kind: 'all_day',
      startDate: '2027-01-31',
      endDate: '2027-02-03',
    },
    rule: { frequency: 'monthly', interval: 1, until: '2027-05-31' },
  });
  render(<SeriesForm {...props} asOf="2027-02-10" series={series} />);
  expect(
    screen.getByLabelText('Första tillfället', { exact: true }),
  ).toHaveValue('2027-03-31');
  expect(screen.getByLabelText('Sista dagen', { exact: true })).toHaveValue(
    '2027-04-02',
  );
});

for (const kind of ['task', 'event'] as const)
  it(
    'shows generated ' + kind + ' date details before confirmation',
    async () => {
      const series = seriesSchema.parse({
        ...base,
        kind,
        template:
          kind === 'task'
            ? {
                title: 'Datum',
                plannedDate: '2027-01-01',
                dueDate: '2027-01-03',
              }
            : {
                title: 'Datum',
                description: '',
                location: '',
                category: 'activity',
                participantIds: [],
                kind: 'all_day',
                startDate: '2027-01-01',
                endDate: '2027-01-04',
              },
        rule: { frequency: 'weekly', interval: 1, until: '2027-03-01' },
      });
      const shown = {
        kind,
        asOf: '2027-01-10',
        timeZone: 'UTC',
        seriesId: id,
        version: 1,
        from: '2027-01-11',
        cancel: [],
        preserved: [],
        skipped: [],
        occurrences: [
          {
            date: '2027-01-15',
            dueDate: kind === 'task' ? '2027-01-17' : null,
            time:
              kind === 'task'
                ? null
                : {
                    kind: 'all_day',
                    startDate: '2027-01-15',
                    endDate: '2027-01-18',
                  },
          },
        ],
      };
      vi.stubGlobal(
        'fetch',
        async () =>
          new Response(JSON.stringify(shown), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      );
      render(<SeriesForm {...props} series={series} />);
      fireEvent.submit(
        screen
          .getByRole('button', { name: 'Förhandsgranska' })
          .closest('form')!,
      );
      expect(
        await screen.findByText(
          kind === 'task'
            ? '2027-01-15 · Senast klart: 2027-01-17'
            : '2027-01-15 – 2027-01-17',
        ),
      ).toBeVisible();
    },
  );

it('keeps household chores short, names one owner and explains daily, weekly and monthly intervals', () => {
  const second = '00000000-0000-4000-8000-000000000002';
  const session = {
    ...props.session,
    user: {
      id,
      displayName: 'Alex',
      email: 'alex@example.test',
      personalWorkspaceId: second,
      onboarded: true,
    },
  };
  render(
    <SeriesForm
      {...props}
      series={null}
      session={session}
      data={{
        ...data,
        assignees: [
          { id, name: 'Alex' },
          { id: second, name: 'Bea' },
        ],
      }}
      chore="2027-01-15"
    />,
  );
  const owner = screen.getByLabelText('Ansvarig');
  expect(owner).toBeRequired();
  expect(owner).toHaveValue(id);
  fireEvent.change(owner, { target: { value: second } });
  expect(screen.queryByLabelText('Senast klart')).toBeNull();
  expect(screen.queryByLabelText('Prioritet')).toBeNull();
  const frequency = screen.getByLabelText('Upprepning');
  expect(screen.getByText('Varje vecka')).toBeVisible();
  fireEvent.change(frequency, { target: { value: 'daily' } });
  expect(screen.getByText('Varje dag')).toBeVisible();
  fireEvent.change(frequency, { target: { value: 'monthly' } });
  fireEvent.change(screen.getByLabelText('Intervall'), {
    target: { value: '2' },
  });
  expect(screen.getByText('Varannan månad')).toBeVisible();
  expect(owner).toHaveValue(second);
});
