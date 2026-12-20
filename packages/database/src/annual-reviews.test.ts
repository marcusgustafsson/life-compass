import { it, expect } from 'vitest';
import { periodBounds } from './annual-reviews';
it('keeps explicit monthly, quarterly and annual bounds including leap years', () => {
  expect(periodBounds(2024, 'monthly', 2)).toEqual({
    start: '2024-02-01',
    end: '2024-02-29',
  });
  expect(periodBounds(1900, 'monthly', 2)).toEqual({
    start: '1900-02-01',
    end: '1900-02-28',
  });
  expect(periodBounds(2027, 'quarterly', 4)).toEqual({
    start: '2027-10-01',
    end: '2027-12-31',
  });
  expect(periodBounds(2027, 'annual', 1)).toEqual({
    start: '2027-01-01',
    end: '2027-12-31',
  });
});
