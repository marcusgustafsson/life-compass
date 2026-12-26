import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app';
describe('health boundary', () => {
  afterEach(() => vi.useRealTimers());
  it('reports a ready database', async () => {
    const app = buildApp({ probe: async () => {} });
    const res = await app.inject('/health/ready');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ready' });
    await app.close();
  });
  it('sanitizes dependency failures', async () => {
    const app = buildApp({
      probe: async () => {
        throw new Error('postgres://secret:password@private');
      },
    });
    const res = await app.inject('/health/ready');
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'unavailable' });
    expect(res.headers['cache-control']).toBe('no-store');
    await app.close();
  });
  it('keeps liveness independent of the database', async () => {
    const app = buildApp({
      probe: async () => {
        throw new Error('offline');
      },
    });
    const res = await app.inject('/health/live');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'alive' });
    await app.close();
  });
  it('bounds a hanging probe to two seconds and cleans up timers', async () => {
    vi.useFakeTimers();
    const app = buildApp({ probe: () => new Promise(() => {}) });
    await app.ready();
    const request = app.inject('/health/ready');
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2000);
    const res = await request;
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'unavailable' });
    expect(vi.getTimerCount()).toBe(0);
    await app.close();
  });
});
it('publishes the actual readiness response contract as OpenAPI', async () => {
  const app = buildApp({ probe: async () => {} });
  const response = await app.inject('/openapi.json');
  expect(response.statusCode).toBe(200);
  const doc = response.json();
  expect(doc.info.title).toBe('Samtid API');
  expect(doc.openapi).toBe('3.0.3');
  expect(
    doc.paths['/health/ready'].get.responses['503'].content['application/json']
      .schema.properties.status.enum,
  ).toEqual(['ready', 'unavailable']);
  await app.close();
});
