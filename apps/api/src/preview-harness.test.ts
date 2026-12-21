import { afterEach, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startPreview, reservePort } from '../../../e2e/preview-server';
const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  cleanups.length = 0;
});
async function root() {
  const path = await mkdtemp(join(tmpdir(), 'kompass-preview-test-'));
  cleanups.push(() => rm(path, { recursive: true, force: true }));
  await mkdir(join(path, 'dist'));
  await writeFile(
    join(path, 'dist/index.html'),
    '<!doctype html><title>Fixture preview</title>',
  );
  return path;
}
it('reports the actual origin when a requested preview port is occupied and keeps its API proxy functional', async () => {
  const api = createServer((_request, response) => {
    response.setHeader('content-type', 'application/json');
    response.end('{"source":"upstream"}');
  });
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  cleanups.push(
    () =>
      new Promise<void>((resolve, reject) =>
        api.close((e) => (e ? reject(e) : resolve())),
      ),
  );
  const address = api.address();
  if (!address || typeof address === 'string') throw Error('No address');
  const instance = await startPreview(address.port, await root(), address.port);
  cleanups.push(() => instance.server.close());
  expect(instance.origin).not.toBe('http://127.0.0.1:' + address.port);
  expect(await (await fetch(instance.origin)).text()).toContain(
    'Fixture preview',
  );
  expect(await (await fetch(instance.origin + '/api/probe')).json()).toEqual({
    source: 'upstream',
  });
});
it('binds distinct live preview ports while keeping the API reservation occupied', async () => {
  const reservation = await reservePort();
  cleanups.push(reservation.release);
  const path = await root();
  const a = await startPreview(reservation.port, path),
    b = await startPreview(reservation.port, path);
  for (const instance of [a, b]) cleanups.push(() => instance.server.close());
  expect(a.origin).not.toBe(b.origin);
  expect([a.origin, b.origin]).not.toContain(
    'http://127.0.0.1:' + reservation.port,
  );
});
