import { it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  reminderInput,
  reminderUpdate,
  preferenceInput,
  reminderSchema,
} from './reminders';

const valid = {
  id: randomUUID(),
  title: 'En lugn stund',
  localStart: '2027-01-03T10:00',
  timeZone: 'Europe/Stockholm',
  disambiguation: 'reject',
  weekStart: null,
};
it('validates a private one-shot reminder and normalizes its stable identity', () => {
  expect(
    reminderInput.parse({
      ...valid,
      id: valid.id.toUpperCase(),
      title: '  Vila  ',
    }),
  ).toEqual({ ...valid, title: 'Vila' });
  for (const patch of [
    { title: '' },
    { title: ' ' },
    { title: 'x'.repeat(81) },
    { recipientId: randomUUID() },
    { id: 'invalid' },
  ])
    expect(reminderInput.safeParse({ ...valid, ...patch }).success).toBe(false);
});
it('uses complete Monday dates for optional week links and real local dates', () => {
  expect(
    reminderInput.parse({ ...valid, weekStart: '2026-12-28' }).weekStart,
  ).toBe('2026-12-28');
  for (const patch of [
    { weekStart: '2027-01-03' },
    { weekStart: '2200-12-29' },
    { localStart: '2027-02-30T10:00' },
    { localStart: '2027-01-03T24:00' },
    { disambiguation: 'guess' },
  ])
    expect(reminderInput.safeParse({ ...valid, ...patch }).success).toBe(false);
});
it('requires explicit preference and update versions', () => {
  expect(preferenceInput.parse({ enabled: true, expectedVersion: 0 })).toEqual({
    enabled: true,
    expectedVersion: 0,
  });
  expect(preferenceInput.safeParse({ enabled: true }).success).toBe(false);
  expect(
    preferenceInput.safeParse({ enabled: false, expectedVersion: -1 }).success,
  ).toBe(false);
  expect(
    reminderUpdate.safeParse({ ...valid, expectedVersion: 0 }).success,
  ).toBe(false);
  expect(
    reminderUpdate.parse({ ...valid, expectedVersion: 1 }).expectedVersion,
  ).toBe(1);
});
it('reads bounded stored zones without depending on the browser timezone database', () => {
  const row = {
    ...valid,
    workspaceId: randomUUID(),
    userId: randomUUID(),
    timeZone: 'Server/New_Zone',
    dueAt: '2027-01-03T09:00:00.000Z',
    sourceOffset: '+01:00',
    state: 'pending',
    attempts: 0,
    nextAttemptAt: '2027-01-03T09:00:00.000Z',
    version: 1,
    createdAt: '2026-12-21T09:00:00.000Z',
  };
  expect(reminderSchema.parse(row).timeZone).toBe('Server/New_Zone');
  for (const patch of [
    { timeZone: '' },
    { timeZone: 'x'.repeat(81) },
    { attempts: 6 },
    { sourceOffset: '' },
  ])
    expect(reminderSchema.safeParse({ ...row, ...patch }).success).toBe(false);
});
it('allows only the local reminders return path after sign-in', async () => {
  const { returnPath } = await import('./accounts');
  const path = '/workspaces/00000000-0000-4000-8000-000000000001/reminders';
  expect(returnPath.safeParse(path).success).toBe(true);
  for (const suffix of [
    '?next=https://example.test',
    '/../groups',
    '//example.test',
  ])
    expect(returnPath.safeParse(path + suffix).success).toBe(false);
});
