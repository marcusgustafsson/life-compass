import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { buildApp } from './app';
const origin = 'http://localhost:5173';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_api_' + randomUUID().replaceAll('-', '');
let runtime: pg.Pool;
let control: pg.Pool;
let app: ReturnType<typeof buildApp>;
let sessionReadBarrier: (() => Promise<void>) | undefined;
beforeAll(async () => {
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  await migrateDatabase(url.toString());
  control = new pg.Pool({ connectionString: url.toString() });
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString() });
  const options = {
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'development' as const,
        origin,
        secret: 'fictional-test-session-secret-32-characters',
      },
    },
  };
  app = buildApp(options);
  app.addHook('preHandler', async (req) => {
    if (req.url === '/api/session' && sessionReadBarrier)
      await sessionReadBarrier();
  });
  await app.ready();
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await control?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});
function browser() {
  let cookie = '';
  let setCookie = '';
  let csrf = '';
  return {
    get cookie() {
      return cookie;
    },
    get setCookie() {
      return setCookie;
    },
    async request(
      method: 'GET' | 'POST' | 'DELETE',
      url: string,
      payload?: object,
      headers: Record<string, string> = {},
    ) {
      const response = await app.inject({
        method,
        url,
        headers: { cookie, origin, 'x-csrf-token': csrf, ...headers },
        ...(payload ? { payload } : {}),
      });
      const set = response.headers['set-cookie'];
      if (set) {
        setCookie = Array.isArray(set) ? set[0]! : set;
        cookie = setCookie.split(';')[0]!;
      }
      if (url === '/api/session' && response.statusCode === 200)
        csrf = response.json().csrfToken;
      return response;
    },
    async login(email: string) {
      expect((await this.request('GET', '/api/session')).statusCode).toBe(200);
      const before = cookie;
      const result = await this.request('POST', '/api/development/accounts', {
        email,
        displayName: email.split('@')[0],
      });
      expect(result.statusCode).toBe(200);
      expect(cookie).not.toBe(before);
      return (await this.request('GET', '/api/session')).json().user as {
        id: string;
        personalWorkspaceId: string;
        onboarded: boolean;
      };
    },
  };
}
it('denies anonymous requests and requires exact Origin and CSRF for mutations', async () => {
  const b = browser();
  expect((await b.request('GET', '/api/session')).json()).toMatchObject({
    mode: 'development',
    user: null,
  });
  expect((await b.request('GET', '/api/groups')).statusCode).toBe(401);
  const data = { email: 'security@example.test', displayName: 'Test' };
  expect(
    (
      await b.request('POST', '/api/development/accounts', data, {
        'x-csrf-token': '',
      })
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await b.request('POST', '/api/development/accounts', data, {
        origin: 'https://elsewhere.test',
      })
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await b.request('POST', '/api/development/accounts', {
        ...data,
        email: 'real@example.com',
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await b.request('POST', '/api/development/accounts', {
        ...data,
        returnTo: '//elsewhere.test',
      })
    ).statusCode,
  ).toBe(400);
});
it('provisions idempotently, rotates sessions, supports skipping onboarding and revokes logout/expired sessions', async () => {
  const b = browser();
  const account = await b.login('alex@example.test');
  expect(account.onboarded).toBe(false);
  // Installed phone use: the session lasts 90 days rather than one hour.
  const day = 24 * 60 * 60 * 1000;
  const cookieExpiry = Date.parse(/Expires=([^;]+)/.exec(b.setCookie)![1]!);
  expect(cookieExpiry).toBeGreaterThan(Date.now() + 89 * day);
  expect(cookieExpiry).toBeLessThanOrEqual(Date.now() + 90 * day);
  expect(b.setCookie).toContain('HttpOnly');
  expect(
    (
      await control.query(
        "SELECT 1 FROM kompass.auth_sessions WHERE data->>'actorId'=$1 AND NOT revoked AND expires_at BETWEEN now()+interval '89 days' AND now()+interval '90 days'",
        [account.id],
      )
    ).rowCount,
  ).toBe(1);
  expect((await b.request('POST', '/api/onboarding', {})).statusCode).toBe(200);
  const old = b.cookie;
  expect((await b.request('POST', '/auth/logout', {})).statusCode).toBe(200);
  expect(
    (await app.inject({ url: '/api/groups', headers: { cookie: old } }))
      .statusCode,
  ).toBe(401);
  const again = await b.login('alex@example.test');
  expect(again).toMatchObject({ ...account, onboarded: true });
  const rotated = b.cookie;
  await b.login('bea@example.test');
  expect(
    (await app.inject({ url: '/api/groups', headers: { cookie: rotated } }))
      .statusCode,
  ).toBe(401);
  await control.query(
    "UPDATE kompass.auth_sessions SET expires_at=now()-interval '1 second' WHERE data->>'actorId'=$1",
    [(await b.request('GET', '/api/session')).json().user.id],
  );
  expect((await b.request('GET', '/api/groups')).statusCode).toBe(401);
});
it('runs email-bound invitation, ownership and immediate removal without exposing private data', async () => {
  const a = browser(),
    b = browser(),
    c = browser();
  const alex = await a.login('owner@example.test');
  const bea = await b.login('member@example.test');
  await c.login('outsider@example.test');
  const created = await a.request('POST', '/api/groups', { name: 'Vännerna' });
  expect(created.statusCode).toBe(201);
  const g = created.json().id as string;
  expect((await c.request('GET', `/api/groups/${g}`)).statusCode).toBe(404);
  const invite = await a.request('POST', `/api/groups/${g}/invitations`, {
    email: 'member@example.test',
  });
  expect(invite.statusCode).toBe(201);
  const token = new URL(invite.json().url).pathname.split('/').pop()!;
  expect((await c.request('GET', `/api/invitations/${token}`)).statusCode).toBe(
    404,
  );
  expect(
    (await b.request('GET', `/api/invitations/${token}`)).json().groupName,
  ).toBe('Vännerna');
  expect((await b.request('GET', '/api/groups')).json()).toEqual([]);
  expect(
    (await b.request('POST', `/api/invitations/${token}/accept`, {}))
      .statusCode,
  ).toBe(200);
  expect(
    (await b.request('POST', `/api/invitations/${token}/accept`, {}))
      .statusCode,
  ).toBe(404);
  const detail = await b.request('GET', `/api/groups/${g}`);
  expect(detail.json().members).toHaveLength(2);
  expect(detail.body).not.toContain(alex.personalWorkspaceId);
  expect(detail.body).not.toContain('owner@example.test');
  expect(
    (await b.request('GET', `/api/groups/${g}/invitations`)).statusCode,
  ).toBe(404);
  expect(
    (await a.request('DELETE', `/api/groups/${g}/members/${alex.id}`))
      .statusCode,
  ).toBe(409);
  expect(
    (await a.request('POST', `/api/groups/${g}/transfer`, { userId: bea.id }))
      .statusCode,
  ).toBe(200);
  expect(
    (await b.request('DELETE', `/api/groups/${g}/members/${alex.id}`))
      .statusCode,
  ).toBe(200);
  expect((await a.request('GET', `/api/groups/${g}`)).statusCode).toBe(404);
  expect((await a.request('GET', '/api/groups')).json()).toEqual([]);
});
it('cannot resurrect logged-out or rotated sessions through late persistence writes', async () => {
  const { sessionStore } = await import('./identity/session-store');
  const store = sessionStore(runtime);
  const id = randomUUID();
  const data = {
    cookie: {
      originalMaxAge: 3600000,
      expires: new Date(Date.now() + 3600000),
    },
    expiresAt: Date.now() + 3600000,
    __fastifySessionMetadata: { generation: 'first' },
  };
  const write = () =>
    new Promise<void>((resolve, reject) =>
      store.set(id, data, (e) => (e ? reject(e) : resolve())),
    );
  const update = (generation: string, next: typeof data) =>
    new Promise<void>((resolve, reject) =>
      store.compareAndSet(id, generation, next, (e) =>
        e ? reject(e) : resolve(),
      ),
    );
  await write();
  await update('first', {
    ...data,
    __fastifySessionMetadata: { generation: 'second' },
  });
  await expect(update('first', data)).rejects.toMatchObject({ code: 'ENOENT' });
  await new Promise<void>((resolve, reject) =>
    store.destroy(id, (e) => (e ? reject(e) : resolve())),
  );
  await expect(update('second', data)).rejects.toMatchObject({
    code: 'ENOENT',
  });
  await expect(write()).rejects.toMatchObject({ code: 'ENOENT' });
  expect(
    await new Promise((resolve) =>
      store.get(id, (_error, session) => resolve(session)),
    ),
  ).toBeNull();
});
it('refuses to start account routes with elevated migration credentials', async () => {
  const elevated = buildApp({
    probe: async () => {},
    accounts: {
      pool: control,
      config: {
        mode: 'development',
        origin,
        secret: 'fictional-secret-at-least-32-characters',
      },
    },
  });
  try {
    const result = await elevated.ready().then(
      () => 'ready',
      (error: Error) => error.message,
    );
    expect(result).toBe('Restricted runtime database role required');
  } finally {
    await elevated.close();
  }
});

it('keeps CSRF tokens from simultaneous tabs valid immediately after sign-in', async () => {
  const b = browser();
  await b.request('GET', '/api/session');
  expect(
    (
      await b.request('POST', '/api/development/accounts', {
        email: 'concurrent@example.test',
        displayName: 'Concurrent',
      })
    ).statusCode,
  ).toBe(200);
  let arrivals = 0;
  let release!: () => void;
  const bothLoaded = new Promise<void>((resolve) => {
    release = resolve;
  });
  sessionReadBarrier = async () => {
    if (++arrivals === 2) release();
    await bothLoaded;
  };
  try {
    const responses = await Promise.all([
      app.inject({ url: '/api/session', headers: { cookie: b.cookie } }),
      app.inject({ url: '/api/session', headers: { cookie: b.cookie } }),
    ]);
    for (const response of responses) {
      expect(response.statusCode).toBe(200);
      const saved = await app.inject({
        method: 'POST',
        url: '/api/onboarding',
        headers: {
          cookie: b.cookie,
          origin,
          'x-csrf-token': response.json().csrfToken,
        },
        payload: {},
      });
      expect(saved.statusCode).toBe(200);
    }
  } finally {
    sessionReadBarrier = undefined;
  }
});

it('closes direct signup on the private Cognito site before any provider request', async () => {
  const hosted = buildApp({
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'cognito',
        origin: 'https://samtid.app',
        secret: 'fictional-secret-at-least-32-characters',
      },
    },
  });
  try {
    const signup = await hosted.inject('/auth/start?intent=signup');
    expect(signup.statusCode).toBe(403);
    expect(signup.headers.location).toBeUndefined();
    const session = await hosted.inject({
      url: '/api/session',
      headers: { 'x-forwarded-proto': 'https' },
    });
    expect(session.json()).toMatchObject({
      mode: 'cognito',
      inviteOnly: true,
      user: null,
    });
    expect(session.headers['set-cookie']).toEqual(
      expect.stringContaining('Secure'),
    );
  } finally {
    await hosted.close();
  }
});

it('allows enrollment only with a pending email-bound invite without revealing group or recipient', async () => {
  const { createHash } = await import('node:crypto');
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const owner = browser();
  await owner.login('invite-owner@example.test');
  const group = (
    await owner.request('POST', '/api/groups', { name: 'Privat grupp' })
  ).json().id;
  const endpoint = '/api/invitation-check';
  const beta = buildApp({
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'cognito',
        origin,
        secret: 'fictional-test-session-secret-32-characters',
        clientId: 'client',
        inviteSignup: true,
      },
    },
  });
  try {
    expect(
      (await beta.inject({ url: '/api/session' })).json().inviteClientId,
    ).toBe('client');
    for (const outcome of ['revoked', 'expired', 'accepted']) {
      const email = outcome + '@example.test';
      const invite = (
        await owner.request('POST', '/api/groups/' + group + '/invitations', {
          email,
        })
      ).json();
      const token = new URL(invite.url).pathname.split('/').pop()!;
      const check = (address: string) =>
        beta.inject({
          url: endpoint,
          headers: {
            authorization: 'Bearer ' + hash(hash(token) + ':' + address),
          },
        });
      expect((await check('other@example.test')).statusCode).toBe(404);
      const result = await check(email);
      expect(result.statusCode).toBe(204);
      expect(result.body).toBe('');
      expect(result.headers['cache-control']).toBe('no-store');
      expect((await app.inject({ url: endpoint })).statusCode).toBe(404);
      if (outcome === 'expired')
        await control.query(
          "UPDATE kompass.invitations SET created_at=now()-interval '9 days',expires_at=now()-interval '2 days' WHERE id=$1",
          [invite.id],
        );
      else if (outcome === 'revoked')
        expect(
          (
            await owner.request(
              'POST',
              '/api/groups/' + group + '/invitations/' + invite.id + '/revoke',
              {},
            )
          ).statusCode,
        ).toBe(200);
      else {
        const recipient = browser();
        await recipient.login(email);
        expect((await recipient.request('GET', '/api/groups')).json()).toEqual(
          [],
        );
        expect(
          (
            await recipient.request(
              'POST',
              '/api/invitations/' + token + '/accept',
              {},
            )
          ).statusCode,
        ).toBe(200);
      }
      expect((await check(email)).statusCode).toBe(404);
    }
  } finally {
    await beta.close();
  }
});
