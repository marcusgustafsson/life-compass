// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { FinancePage } from './page';
vi.mock('../planning/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../planning/shared')>()),
  WorkspaceFrame: ({ children }: { children: (id: string) => ReactNode }) =>
    children('11111111-1111-4111-8111-111111111111'),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it('shows a local recoverable history error instead of indefinite loading and restores the chart on retry', async () => {
  let failed = true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const path = String(input);
      let body: unknown;
      if (path.endsWith('/context'))
        body = { asOf: '2026-01-01', timeZone: 'Europe/Stockholm' };
      else if (path.endsWith('/accounts'))
        body = { accounts: [], totals: [], financialGoals: [] };
      else if (path.endsWith('/snapshots')) {
        if (failed)
          return new Response(JSON.stringify({ code: 'UNAVAILABLE' }), {
            status: 500,
          });
        body = {
          items: [
            {
              id: '33333333-3333-4333-8333-333333333333',
              workspaceId: '11111111-1111-4111-8111-111111111111',
              asOf: '2026-01-01',
              recordedAt: '2026-01-01T10:00:00Z',
              revision: 1,
              authorName: 'Demo',
              totals: [
                {
                  currency: 'SEK',
                  assets: '12.34',
                  liabilities: '0.00',
                  net: '12.34',
                },
              ],
            },
          ],
          nextCursor: null,
        };
      } else throw Error('Unexpected request: ' + path);
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FinancePage
          session={{
            mode: 'development',
            csrfToken: 'test',
            user: {
              id: '22222222-2222-4222-8222-222222222222',
              personalWorkspaceId: '11111111-1111-4111-8111-111111111111',
              displayName: 'Demo',
              email: 'demo@example.test',
              onboarded: true,
            },
          }}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const panel = await screen.findByRole('region', {
    name: 'Ekonomin över tid',
  });
  await within(panel).findByRole('alert');
  expect(within(panel).queryByRole('status')).not.toBeInTheDocument();
  failed = false;
  await userEvent.click(
    within(panel).getByRole('button', { name: 'Försök igen' }),
  );
  await within(panel).findByRole('img', { name: 'Sparat netto i SEK' });
  expect(
    within(panel).getByRole('heading', { name: 'Ekonomin över tid', level: 2 }),
  ).toBeVisible();
  expect(
    within(panel).getByRole('heading', { name: 'SEK', level: 3 }),
  ).toBeVisible();
  expect(within(panel).queryByRole('alert')).not.toBeInTheDocument();
  client.clear();
});
