import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const origin = 'http://127.0.0.1:3001';
const mode = process.argv[2];
assert(mode === 'seed' || mode === 'verify');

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
  const ready = await fetch(origin + '/health/ready', {
    signal: AbortSignal.timeout(2500),
  }).catch(() => null);
  if (ready?.ok) break;
  assert(retry < 60, 'API did not become ready');
  await delay(250);
}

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

const timings: number[] = [];
async function check(person: typeof a, other: typeof a) {
  await person.request(other.personal + '/tasks', undefined, 404);
  await person.request(other.personal + '/tasks', { title: 'Forbidden' }, 404);
  for (let i = 0; i < 10; i++) {
    for (const path of [
      '/overview',
      person.personal + '/everyday-summary',
      person.personal + '/tasks',
      list,
    ]) {
      const started = performance.now();
      const result = await person.request<{ tasks: { title: string }[] }>(path);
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
