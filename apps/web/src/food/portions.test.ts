import { expect, it } from 'vitest';
import { scale } from './portions';
it('scales from the saved serving count each time with no decimal drift', () => {
  expect(scale('400', 4, 2)).toBe('200');
  expect(scale('400', 4, 6)).toBe('600');
  expect(scale('0.1', 1, 3)).toBe('0,3');
  expect(scale('0.125', 4, 1)).toBe('0,03125');
  expect(scale(null, 4, 6)).toBe('');
  expect(scale('1', 3, 2)).toBe('2/3');
  expect(scale('1', 3, 4)).toBe('1 1/3');
  expect(() => scale('3', 0, 2)).toThrow();
});
