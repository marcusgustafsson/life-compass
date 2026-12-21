// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { ProgressRing } from './progress';
afterEach(cleanup);
it('keeps absent progress distinct from measured zero', () => {
  const view = render(<ProgressRing percent={null} label="Lugnare vardag" />);
  expect(screen.queryByText('0 %')).not.toBeInTheDocument();
  expect(screen.getByText('—')).toBeVisible();
  view.rerender(<ProgressRing percent={0} label="Lugnare vardag" />);
  expect(screen.getByText('0 %')).toBeVisible();
});
it('shows the server supplied goal percentage and an accessible name', () => {
  render(<ProgressRing percent={58.3} label="Läsa böcker" />);
  expect(
    screen.getByRole('img', { name: 'Läsa böcker: 58,3 %' }),
  ).toBeVisible();
});
