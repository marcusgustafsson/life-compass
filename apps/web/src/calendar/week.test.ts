import { expect, it } from 'vitest';
import { layout, weekNumber, workspaceDateFormat } from './week';
const at = (minute: number) =>
  new Date(Date.UTC(2027, 0, 4, 0, minute)).toISOString();
const day = {
  date: '2027-01-04',
  startAt: at(0),
  endAt: at(1440),
  intervals: [{ startAt: at(0), endAt: at(1440) }],
};
const slot = (a: number, b: number) => ({ startAt: at(a), endAt: at(b) });
it('uses ISO weeks across years', () => {
  expect(weekNumber('2026-12-28')).toBe(53);
  expect(weekNumber('2027-01-04')).toBe(1);
  expect(weekNumber('2025-12-29')).toBe(1);
});
it('packs overlapping appointments, releases touching lanes and clips midnight', () => {
  const positions = layout(day, [
    slot(60, 120),
    slot(0, 60),
    slot(30, 90),
    slot(1400, 1500),
  ]);
  expect(positions?.map((x) => [x.start, x.end, x.lane, x.width])).toEqual([
    [0, 60, 0, 2],
    [30, 90, 1, 2],
    [60, 120, 0, 2],
    [1400, 1440, 0, 1],
  ]);
  expect(layout(day, [slot(-80, 30)])?.[0]?.start).toBe(0);
  expect(layout(day, [])).toEqual([]);
});
it('uses the agenda when time is irregular or a target would be too small', () => {
  expect(layout({ ...day, intervals: [] }, [])).toBeNull();
  expect(layout({ ...day, intervals: [slot(0, 1380)] }, [])).toBeNull();
  expect(
    layout({ ...day, intervals: [slot(0, 120), slot(120, 1500)] }, []),
  ).toBeNull();
  expect(layout(day, [slot(0, 10)])).toBeNull();
  expect(layout(day, Array(4).fill(slot(0, 60)))).toBeNull();
});
it('sends three simultaneous events to an agenda to keep narrow targets usable', () => {
  expect(layout(day, Array(3).fill(slot(0, 60)))).toBeNull();
});
it('disables the current time marker for unsupported zones', () => {
  expect(workspaceDateFormat('Mars/Olympus')).toBeUndefined();
  expect(
    workspaceDateFormat('Europe/Stockholm')?.format(
      new Date('2027-01-04T23:30:00Z'),
    ),
  ).toBe('2027-01-05');
});
