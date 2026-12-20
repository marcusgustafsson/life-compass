import { onlineManager } from '@tanstack/react-query';
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './app';
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
});
it('announces loading then a healthy connection', async () => {
  let resolve!: (r: Response) => void;
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  render(<App />);
  expect(screen.getByRole('status')).toHaveTextContent(
    'Kontrollerar anslutningen…',
  );
  resolve(new Response(JSON.stringify({ status: 'ready' })));
  expect(await screen.findByText('Anslutningen fungerar')).toBeVisible();
});
it.each([
  [
    'database unavailable',
    () =>
      Promise.resolve(
        new Response(JSON.stringify({ status: 'unavailable' }), {
          status: 503,
        }),
      ),
  ],
  ['network failure', () => Promise.reject(new Error('network'))],
  ['malformed JSON', () => Promise.resolve(new Response('not json'))],
  [
    'invalid contract',
    () => Promise.resolve(new Response(JSON.stringify({ status: 'unknown' }))),
  ],
  [
    'wrong HTTP status',
    () =>
      Promise.resolve(
        new Response(JSON.stringify({ status: 'ready' }), { status: 500 }),
      ),
  ],
] as const)('shows a recoverable error for %s', async (_name, response) => {
  vi.stubGlobal('fetch', response);
  render(<App />);
  expect(
    await screen.findByText('Det gick inte att ansluta just nu.'),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Försök igen' })).toBeEnabled();
});
it('recovers through keyboard retry and prevents duplicate requests while pending', async () => {
  let calls = 0;
  let resolve!: (r: Response) => void;
  vi.stubGlobal('fetch', () => {
    calls++;
    return calls === 1
      ? Promise.reject(new Error('offline'))
      : new Promise<Response>((r) => {
          resolve = r;
        });
  });
  const user = userEvent.setup();
  render(<App />);
  const retry = await screen.findByRole('button', { name: 'Försök igen' });
  retry.focus();
  expect(retry).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(retry).toBeDisabled();
  await user.keyboard('{Enter}{Enter}');
  expect(calls).toBe(2);
  resolve(new Response(JSON.stringify({ status: 'ready' })));
  expect(await screen.findByText('Anslutningen fungerar')).toBeVisible();
  expect(retry).toHaveFocus();
});

it('reports failure when rechecking a previously healthy connection offline', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ready' })))
    .mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetcher);
  render(<App />);
  await screen.findByText('Anslutningen fungerar');
  window.dispatchEvent(new Event('offline'));
  await userEvent.click(
    screen.getByRole('button', { name: 'Kontrollera igen' }),
  );
  expect(
    await screen.findByText('Det gick inte att ansluta just nu.'),
  ).toBeVisible();
});

it('deduplicates two immediate retries after a 503 response', async () => {
  let calls = 0;
  vi.stubGlobal('fetch', () => {
    calls++;
    return calls === 1
      ? Promise.resolve(
          new Response(JSON.stringify({ status: 'unavailable' }), {
            status: 503,
          }),
        )
      : new Promise<Response>(() => {});
  });
  render(<App />);
  const retry = await screen.findByRole('button', { name: 'Försök igen' });
  act(() => {
    retry.click();
    retry.click();
  });
  expect(calls).toBe(2);
});

it('provides a first keyboard stop that skips navigation to content', async () => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(JSON.stringify({ status: 'ready' }))),
  );
  const user = userEvent.setup();
  render(<App />);
  await user.tab();
  const skip = screen.getByRole('link', { name: 'Hoppa till innehåll' });
  expect(skip).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('main')).toHaveFocus();
});
it('opens navigation, closes on Escape and restores menu focus', async () => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(JSON.stringify({ status: 'ready' }))),
  );
  const user = userEvent.setup();
  render(<App />);
  const menu = screen.getByRole('button', { name: 'Meny' });
  await user.click(menu);
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  screen.getByRole('link', { name: 'Anslutning' }).focus();
  await user.keyboard('{Escape}');
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(menu).toHaveFocus();
});
it('moves focus to the selected section and closes the mobile navigation', async () => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(JSON.stringify({ status: 'ready' }))),
  );
  const user = userEvent.setup();
  render(<App />);
  const menu = screen.getByRole('button', { name: 'Meny' });
  await user.click(menu);
  await user.click(screen.getByRole('link', { name: 'Anslutning' }));
  expect(screen.getByRole('region')).toHaveFocus();
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('Ingen arbetsyta vald')).toBeVisible();
});
