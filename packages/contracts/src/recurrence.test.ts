import { it, expect } from 'vitest';
import { recurrenceInput } from './recurrence';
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
