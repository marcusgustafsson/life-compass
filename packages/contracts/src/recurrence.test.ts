import { it, expect } from 'vitest';
import { recurrenceInput, seriesSchema } from './recurrence';
const task = (plannedDate = '2027-01-01') => ({
  kind: 'task',
  template: { title: 'Vattna', plannedDate },
  rule: { frequency: 'daily', interval: 1, until: '2028-01-01' },
});
it('accepts a finite horizon of366 dates and rejects unbounded or backwards recurrence', () => {
  expect(recurrenceInput.parse(task())).toMatchObject({
    template: { title: 'Vattna', checklist: [], dueDate: null },
    rule: { until: '2028-01-01' },
  });
  for (const rule of [
    { frequency: 'daily', interval: 1, until: '2028-01-02' },
    { frequency: 'daily', interval: 1, until: '2026-12-31' },
    { frequency: 'daily', interval: 0, until: '2027-01-31' },
    { frequency: 'weekly', interval: 13, until: '2027-01-31' },
    { frequency: 'monthly', interval: 1.5, until: '2027-01-31' },
    { frequency: 'yearly', interval: 1, until: '2027-01-31' },
    { frequency: 'daily', interval: 1 },
  ])
    expect(recurrenceInput.safeParse({ ...task(), rule }).success).toBe(false);
});
it('requires a valid planned date and independent single-line checklist template entries', () => {
  const input = {
    ...task(),
    rule: { frequency: 'daily', interval: 1, until: '2027-01-31' },
  };
  for (const template of [
    { title: 'Vattna', plannedDate: null },
    { title: 'Vattna', plannedDate: '2027-02-30' },
    { title: 'Vattna', plannedDate: '2027-01-01', checklist: ['Dela\ninte'] },
    { title: 'Vattna', plannedDate: '2027-01-01', checklist: [''] },
    {
      title: 'Vattna',
      plannedDate: '2027-01-01',
      checklist: Array.from({ length: 31 }, () => 'För många'),
    },
  ])
    expect(recurrenceInput.safeParse({ ...input, template }).success).toBe(
      false,
    );
  expect(
    recurrenceInput.parse({
      ...input,
      template: {
        title: 'Vattna',
        plannedDate: '2027-01-01',
        checklist: ['  Ta vatten  '],
      },
    }),
  ).toMatchObject({ template: { checklist: ['Ta vatten'] } });
});

it('reads server-validated event templates without requiring the browser timezone database to recognize them', () => {
  const template = {
    kind: 'timed',
    title: 'Ny tidszon',
    description: '',
    location: '',
    category: 'activity',
    participantIds: [],
    localStart: '2090-01-01T10:00',
    timeZone: 'Future/ServerZone',
    durationMinutes: 60,
    disambiguation: 'reject',
  };
  const input = {
    kind: 'event',
    template,
    rule: { frequency: 'daily', interval: 1, until: '2090-01-03' },
  };
  expect(recurrenceInput.safeParse(input).success).toBe(false);
  expect(
    seriesSchema.parse({
      ...input,
      id: '00000000-0000-4000-8000-000000000001',
      workspaceId: '00000000-0000-4000-8000-000000000002',
      generation: 1,
      version: 1,
      stoppedFrom: null,
    }),
  ).toMatchObject({ template: { timeZone: 'Future/ServerZone' } });
});
