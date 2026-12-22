// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import type { Assessment } from '@kompass/contracts/planning';
import { AssessmentRadar } from './radar';
afterEach(cleanup);
const assessment = (ids: string[]) =>
  ({
    assessedOn: '2026-01-01',
    entries: ids.map((areaId) => ({
      areaId,
      areaTitle: areaId,
      satisfaction: 5,
    })),
  }) as Assessment;
it('does not invent a previous zero or polygon when an area was absent', () => {
  const { container } = render(
    <AssessmentRadar
      current={assessment(['a', 'b', 'c'])}
      previous={assessment(['b', 'a'])}
    />,
  );
  expect(
    screen.getByRole('img', { name: 'Livshjul – nöjdhet per område' }),
  ).toBeVisible();
  expect(container.querySelectorAll('polygon')).toHaveLength(6);
  expect(container.querySelectorAll('circle')).toHaveLength(5);
});
it('matches comparison areas by identity even when order changed', () => {
  const before = assessment(['c', 'a', 'b']);
  before.entries[0]!.satisfaction = 8;
  const { container } = render(
    <AssessmentRadar current={assessment(['a', 'b', 'c'])} previous={before} />,
  );
  expect(container.querySelectorAll('polygon')).toHaveLength(7);
  const circles = container.querySelectorAll('circle');
  expect(circles[0]?.getAttribute('cy')).toBe('105');
});
it('uses the existing bars instead for fewer than three or more than twelve areas', () => {
  const { container, rerender } = render(
    <AssessmentRadar current={assessment(['a', 'b'])} />,
  );
  expect(container).toBeEmptyDOMElement();
  rerender(
    <AssessmentRadar
      current={assessment(Array.from({ length: 13 }, (_, i) => String(i)))}
    />,
  );
  expect(container).toBeEmptyDOMElement();
});

it('leaves a gap for a missing rating and uses the selected dimension', () => {
  const current = assessment(['a', 'b', 'c']);
  Object.assign(current.entries[0]!, { satisfaction: null, target: 9 });
  Object.assign(current.entries[1]!, { target: 7 });
  Object.assign(current.entries[2]!, { target: 5 });
  const { container, rerender } = render(<AssessmentRadar current={current} />);
  expect(container.querySelectorAll('polygon')).toHaveLength(5);
  expect(container.querySelectorAll('circle')).toHaveLength(2);
  rerender(<AssessmentRadar current={current} dimension="target" />);
  expect(container.querySelectorAll('circle')).toHaveLength(3);
  expect(container.querySelector('circle')?.getAttribute('cy')).toBe('61');
});
