import { it, expect } from 'vitest';
import {
  capitalAssumptions,
  savedScenarioInput,
  savedScenarioUpdate,
} from './capital-scenarios';
const assumptions = {
  start: '100',
  monthly: '0.1',
  currency: 'SEK',
  years: 10,
  rateA: -5000,
  rateB: 5000,
  inflation: 2000,
};
const input = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  title: ' Test ',
  note: '',
  modelVersion: 1,
  assumptions,
};
it('normalizes exact money and names without coercing numbers', () => {
  expect(savedScenarioInput.parse(input)).toMatchObject({
    title: 'Test',
    assumptions: { start: '100.00', monthly: '0.10' },
  });
  expect(
    capitalAssumptions.safeParse({ ...assumptions, start: 100 }).success,
  ).toBe(false);
});
it('bounds every assumption and rejects unsupported models or extra output fields', () => {
  for (const change of [
    { start: '10000000000000' },
    { monthly: '0.001' },
    { years: 0 },
    { years: 51 },
    { rateA: -5001 },
    { rateB: 5001 },
    { rateA: 0.1 },
    { inflation: -1 },
    { inflation: 2001 },
    { currency: 'GBP' },
  ])
    expect(
      capitalAssumptions.safeParse({ ...assumptions, ...change }).success,
    ).toBe(false);
  for (const change of [
    { title: ' ' },
    { title: 'a'.repeat(81) },
    { note: 'a'.repeat(2001) },
    { modelVersion: 2 },
    { version: 1 },
  ])
    expect(savedScenarioInput.safeParse({ ...input, ...change }).success).toBe(
      false,
    );
  expect(
    savedScenarioUpdate.safeParse({
      ...input,
      archived: false,
      expectedVersion: 0,
    }).success,
  ).toBe(false);
  expect(
    savedScenarioUpdate.parse({ ...input, archived: false, expectedVersion: 1 })
      .expectedVersion,
  ).toBe(1);
});
