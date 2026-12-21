// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { FinancialHistory } from './history-chart';
afterEach(cleanup);
it.each(['0.00', '-12.34', '999999999999999.99'])(
  'renders a single exact observation %s without invalid geometry',
  (net) => {
    const { container } = render(
      <FinancialHistory
        rows={[
          {
            asOf: '2026-01-01',
            revision: 2,
            totals: [
              { currency: 'SEK', assets: '0.00', liabilities: '0.00', net },
            ],
          },
        ]}
      />,
    );
    expect(
      screen.getByRole('img', { name: 'Sparat netto i SEK' }),
    ).toBeVisible();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(container.textContent).toContain(net.replace('.', ',') + ' SEK');
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  },
);
it('does not draw a line through a missing currency observation', () => {
  const rows = ['2026-01-01', '2026-02-01', '2026-03-01'].map((asOf, i) => ({
    asOf,
    revision: 1,
    totals:
      i === 1
        ? []
        : [
            {
              currency: 'SEK' as const,
              assets: '0.00',
              liabilities: '0.00',
              net: String(i) + '.00',
            },
          ],
  }));
  const { container } = render(<FinancialHistory rows={rows} />);
  expect(container.querySelector('path')?.getAttribute('d')).not.toContain('L');
  expect(container.textContent).toContain('Uppgift saknas');
});
