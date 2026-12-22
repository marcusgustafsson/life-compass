import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const mode = process.argv[2];
assert(mode === 'seed' || mode === 'verify' || mode === 'load');
const origin =
  mode === 'load' ? 'http://127.0.0.1:8080' : 'http://127.0.0.1:3001';

async function login(name: string) {
  const cookies = new Map<string, string>();
  async function request<T = unknown>(
    path: string,
    body?: object,
    status = 200,
  ): Promise<T> {
    const headers = new Headers({ origin });
    if (body) {
      const session = await request<{ csrfToken: string }>('/session');
      headers.set('x-csrf-token', session.csrfToken);
      headers.set('content-type', 'application/json');
    }
    headers.set('cookie', [...cookies.values()].join('; '));
    const response = await fetch(origin + '/api' + path, {
      method: body ? 'POST' : 'GET',
      ...(body && { body: JSON.stringify(body) }),
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    for (const cookie of response.headers.getSetCookie()) {
      cookies.set(cookie.slice(0, cookie.indexOf('=')), cookie.split(';')[0]!);
    }
    assert.equal(
      response.status,
      status,
      'Unexpected API status for ' + path.split('/')[1],
    );
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json() as Promise<T>;
  }
  const email = name + '@example.test';
  await request('/development/accounts', { email, displayName: name });
  if (mode === 'seed') await request('/onboarding', {});
  const { user } = await request<{ user: { personalWorkspaceId: string } }>(
    '/session',
  );
  return {
    request,
    email,
    personal: '/workspaces/' + user.personalWorkspaceId,
    title: 'Private ' + name,
  };
}

for (let retry = 0; ; retry++) {
  const ready = await fetch('http://127.0.0.1:3001/health/ready', {
    signal: AbortSignal.timeout(2500),
  }).catch(() => null);
  if (ready?.ok) break;
  assert(retry < 60, 'API did not become ready');
  await delay(250);
}

if (mode === 'load') await checkSite();
const [a, b] = await Promise.all([login('Alex'), login('Sam')]);
assert.notEqual(a.personal, b.personal);
if (mode === 'seed') {
  const group = await a.request<{ id: string }>(
    '/groups',
    { name: 'Pilot' },
    201,
  );
  const invitation = await a.request<{ url: string }>(
    '/groups/' + group.id + '/invitations',
    { email: b.email },
    201,
  );
  const token = new URL(invitation.url).pathname.split('/').pop();
  await b.request('/invitations/' + token + '/accept', {});
  for (const person of [a, b])
    await person.request(person.personal + '/tasks', { title: person.title });
}

const { workspaces } = await a.request<{
  workspaces: { kind: string; id: string }[];
}>('/overview');
const shared = workspaces.find((w) => w.kind === 'group');
assert(shared, 'Missing restored group');
const list = '/workspaces/' + shared.id + '/tasks';
if (mode === 'seed') await a.request(list, { title: 'Shared' });

if (mode === 'load') {
  await measureDashboard('/workspaces/' + shared.id);
} else {
  const timings: number[] = [];
  async function check(person: typeof a, other: typeof a) {
    await person.request(other.personal + '/tasks', undefined, 404);
    await person.request(
      other.personal + '/tasks',
      { title: 'Forbidden' },
      404,
    );
    for (let i = 0; i < 10; i++) {
      for (const path of [
        '/overview',
        person.personal + '/everyday-summary',
        person.personal + '/tasks',
        list,
      ]) {
        const started = performance.now();
        const result = await person.request<{ tasks: { title: string }[] }>(
          path,
        );
        timings.push(performance.now() - started);
        if (path.endsWith('/tasks'))
          assert.deepEqual(
            result.tasks.map((t) => t.title),
            [path === list ? 'Shared' : person.title],
          );
      }
    }
  }
  await Promise.all([check(a, b), check(b, a)]);
  if (mode === 'verify') {
    await b.request(list, { title: 'After recovery' });
    const { tasks } = await a.request<{ tasks: { title: string }[] }>(list);
    assert.deepEqual(tasks.map((t) => t.title).sort(), [
      'After recovery',
      'Shared',
    ]);
    console.log('Restored group accepts new work from its second member');
  }
  timings.sort((x, y) => x - y);
  console.log(
    mode,
    timings.length,
    'successful reads, p95 ms',
    timings[Math.ceil(timings.length * 0.95) - 1]!.toFixed(1),
    'private read/write isolation OK',
  );
}
async function measureDashboard(sharedRoot: string) {
  const batches: number[] = [];
  const writes: number[] = [];
  const summaries: number[] = [];
  async function run(person: typeof a) {
    for (let i = 0; i < 10; i++) {
      const start = performance.now();
      const scope = i % 2 === 0 ? person.personal : sharedRoot;
      const [items] = await Promise.all([
        person.request<{ tasks: { title: string }[] }>(
          scope + '/tasks?view=checklist',
        ),
        person.request('/overview'),
        person.request(scope + '/mission'),
        person.request(scope + '/assessments/latest'),
        person.request(scope + '/exercises'),
        person
          .request(scope + '/everyday-summary')
          .then(() => summaries.push(performance.now() - start)),
      ]);
      batches.push(performance.now() - start);
      if (i === 0) {
        assert.equal(items.tasks.length, 101);
        console.log(
          'Initial checklist',
          items.tasks.length,
          'tasks,',
          Buffer.byteLength(JSON.stringify(items)),
          'bytes',
        );
      }
      const beforeWrite = performance.now();
      const created = await person.request<{ title: string }>(
        sharedRoot + '/tasks',
        { title: 'Group ' + person.email.split('@')[0] + ' ' + i },
      );
      writes.push(performance.now() - beforeWrite);
      assert.equal(
        created.title,
        'Group ' + person.email.split('@')[0] + ' ' + i,
      );
    }
  }
  await Promise.all([run(a), run(b)]);
  const p95 = (values: number[]) =>
    values.sort((x, y) => x - y)[Math.ceil(values.length * 0.95) - 1]!;
  console.log(
    '20 batches, p95 ms',
    p95(batches).toFixed(1),
    'summary',
    p95(summaries).toFixed(1),
    '20 writes incl. CSRF',
    p95(writes).toFixed(1),
  );
  assert(p95(batches) <= 200 && p95(writes) <= 150, 'Latency target exceeded');
}
async function checkSite() {
  const page = await fetch(origin + '/overview');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  const asset = (await page.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert(asset);
  const raw = await fetch(origin + asset, {
    headers: { 'accept-encoding': 'identity' },
  });
  const original = await raw.text();
  for (const encoding of ['br', 'gzip']) {
    const file: Response = await fetch(origin + asset, {
      headers: { 'accept-encoding': encoding },
    });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-encoding'), encoding);
    assert.match(file.headers.get('cache-control') ?? '', /immutable/);
    assert.match(file.headers.get('vary') ?? '', /accept-encoding/i);
    assert((await file.text()) === original, 'Static asset mismatch');
    console.log(
      encoding,
      file.headers.get('content-length'),
      'bytes vs',
      Buffer.byteLength(original),
    );
  }
  for (const path of [
    '/assets/missing.js',
    '/health/ready',
    '/openapi.json',
    '/auth/missing',
    '/api/missing',
  ]) {
    const missing = await fetch(origin + path);
    assert.equal(missing.status, 404);
    assert(!missing.headers.get('cache-control')?.includes('immutable'));
  }
}
