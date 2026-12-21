import { it, expect } from 'vitest';
import { seriesSchema } from '@kompass/contracts/recurrence';
import { continuationDate } from './dates';
it.each([
  ['weekly', 2, '2027-01-01', '2027-01-18', '2027-01-29'],
  ['daily', 3, '2027-01-01', '2027-01-11', '2027-01-13'],
  ['monthly', 2, '2027-01-31', '2027-04-01', '2027-05-31'],
  ['monthly', 12, '2028-02-29', '2029-01-01', '2032-02-29'],
] as const)(
  'keeps %s interval %i aligned with the original date',
  (frequency, interval, anchor, minimum, expected) => {
    const series = seriesSchema.parse({
      id: '00000000-0000-4000-8000-000000000001',
      workspaceId: '00000000-0000-4000-8000-000000000002',
      generation: 1,
      version: 1,
      stoppedFrom: null,
      kind: 'task',
      template: { title: 'Rytm', plannedDate: anchor },
      rule: { frequency, interval, until: anchor },
    });
    expect(continuationDate(series, minimum)).toBe(expected);
  },
);
