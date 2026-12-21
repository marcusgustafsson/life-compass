import { afterEach, expect, it, vi } from 'vitest';
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { z } from 'zod';
import { DemoClient } from './client';
import { developmentDemoAccount } from '../../../../packages/contracts/src/accounts';
const response = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  ({
    status: () => status,
    ok: () => status >= 200 && status < 300,
    json: async () => body,
    headers: () => headers,
  }) as APIResponse;
afterEach(() => vi.useRealTimers());
for (const mode of ['cognito', 'disabled'])
  it('does not write demo data in ' + mode + ' mode', async () => {
    const post = vi.fn(),
      get = vi
        .fn()
        .mockResolvedValue(
          response(200, { mode, user: null, csrfToken: 'test' }),
        );
    const client = new DemoClient(
      { get, post } as unknown as APIRequestContext,
      'http://localhost:5173',
    );
    await expect(client.login(developmentDemoAccount)).rejects.toThrow(
      'development authentication',
    );
    expect(post).not.toHaveBeenCalled();
  });
it('respects Retry-After before repeating an explicitly rate-limited write', async () => {
  vi.useFakeTimers();
  const post = vi
    .fn()
    .mockResolvedValueOnce(response(429, {}, { 'retry-after': '2' }))
    .mockResolvedValueOnce(response(200, { ok: true }));
  const client = new DemoClient(
    { post } as unknown as APIRequestContext,
    'http://localhost:5173',
  );
  client.session = { mode: 'development', user: null, csrfToken: 'test' };
  const pending = client.post(
    '/api/example',
    { id: 'same-request' },
    z.object({ ok: z.boolean() }),
  );
  await vi.advanceTimersByTimeAsync(1999);
  expect(post).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await expect(pending).resolves.toEqual({ ok: true });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);
});
it('does not replay a failed write with an uncertain server outcome', async () => {
  const post = vi.fn().mockResolvedValue(response(500, {}));
  const client = new DemoClient(
    { post } as unknown as APIRequestContext,
    'http://localhost:5173',
  );
  client.session = { mode: 'development', user: null, csrfToken: 'test' };
  await expect(
    client.post('/api/example', {}, z.object({ ok: z.boolean() })),
  ).rejects.toThrow('(500)');
  expect(post).toHaveBeenCalledTimes(1);
});
