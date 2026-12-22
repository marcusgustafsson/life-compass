// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { assessmentSchema } from '@kompass/contracts/planning';
import { AssessmentChart } from './chart';
import { wheelMessages as w } from './messages';
afterEach(cleanup);

it('keeps wheel questions in area order, prioritizes attention, and compares only earlier ratings', () => {
  const current = assessmentSchema.parse({
    id: crypto.randomUUID(),
    workspaceId: crypto.randomUUID(),
    title: 'Vinter',
    assessedOn: '2026-12-01',
    recordedAt: '2026-12-01T10:00:00Z',
    entries: [null, 5, 6, 7, 5].map((satisfaction, i) => ({
      areaId: crypto.randomUUID(),
      areaTitle: String(i),
      areaDescription: null,
      satisfaction,
      importance: 8,
      target: 9,
    })),
  });
  const previous = {
    ...current,
    assessedOn: '2025-12-01',
    entries: current.entries.map((e) => ({ ...e, satisfaction: 2 })),
  };
  const { rerender } = render(
    <AssessmentChart current={current} previous={previous} />,
  );
  const prompts = screen.getByRole('region', { name: w.prompts });
  expect(prompts).toHaveTextContent(
    [w.prompts, '1 · ' + w.attention, '2 · ' + w.gap, '3 · ' + w.progress].join(
      '',
    ),
  );
  expect(prompts).not.toHaveTextContent('4 ·');
  rerender(
    <AssessmentChart
      current={current}
      previous={{ ...previous, assessedOn: '2027-01-01' }}
    />,
  );
  expect(prompts).not.toHaveTextContent(w.progress);
  expect(prompts).toHaveTextContent('4 · ' + w.attention);
});
