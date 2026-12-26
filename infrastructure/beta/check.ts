import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrateDatabase } from '../../packages/database/src/migrate';
import {
  definitions,
  exerciseKind,
  isReflection,
} from '../../packages/contracts/src/exercises';
import type { Task } from '../../packages/contracts/src/everyday';
import { startDatabase } from './database';
import { inspect } from './guard';
import { openApp, household, type App } from './household';

async function previousSchema(url: string) {
  const dir = await mkdtemp(join(tmpdir(), 'kompass-pre-handoffs-'));
  try {
    await cp('packages/database/migrations', dir, { recursive: true });
    const path = join(dir, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.slice(0, 35);
    assert.equal(journal.entries.at(-1).tag, '0034_dreams');
    await writeFile(path, JSON.stringify(journal));
    await migrateDatabase(url, { migrationsFolder: dir });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const origin = 'http://127.0.0.1:4179';
async function client(app: App, displayName: string) {
  let cookie = '';
  async function request<T = unknown>(
    url: string,
    body?: object,
    status = 200,
  ): Promise<T> {
    const headers: Record<string, string> = { origin };
    if (body)
      headers['x-csrf-token'] = (
        await request<{ csrfToken: string }>('/api/session')
      ).csrfToken;
    const r = await app.inject({
      url,
      method: body ? 'POST' : 'GET',
      headers: { ...headers, cookie },
      ...(body ? { payload: body } : {}),
    });
    assert.equal(r.statusCode, status, url + ' returned ' + r.statusCode);
    if (r.headers['set-cookie'])
      cookie = String(r.headers['set-cookie']).split(';')[0]!;
    return r.json();
  }
  await request('/api/development/accounts', {
    displayName,
    email: displayName.toLowerCase() + '@beta.test',
  });
  const { user } = await request<{
    user: { id: string; personalWorkspaceId: string };
  }>('/api/session');
  return { request, user, cookie };
}

const db = await startDatabase(false);
try {
  await previousSchema(db.ownerUrl);
  const api = await openApp(db.runtime, origin);
  const w = await household(api.pool);
  const root = '/api/workspaces/' + w;
  const list = root + '/tasks';
  const date = '2090-01-02';
  let priorCookie = '';
  try {
    const alex = await client(api.app, 'Alex'),
      sam = await client(api.app, 'Sam');
    const privatePath =
      '/api/workspaces/' + alex.user.personalWorkspaceId + '/exercises';
    const input = {
      kind: 'task',
      template: {
        title: 'Veckoplanering',
        plannedDate: date,
        assigneeId: sam.user.id,
        checklist: ['Stäm av kalendern'],
      },
      rule: { frequency: 'weekly', interval: 1, until: '2090-12-31' },
    };
    const expectedPreview = await alex.request(
      root + '/recurrence/preview',
      input,
    );
    await alex.request(root + '/recurrence', {
      requestId: randomUUID(),
      input,
      expectedPreview,
    });
    const { tasks } = await sam.request<{ tasks: Task[] }>(list);
    assert.equal(tasks.length, 52);
    const task = tasks.find((t) => t.plannedDate === date)!;
    const change = {
      ...task,
      status: 'completed',
      expectedVersion: task.version,
    };
    await sam.request(list + '/' + task.id + '/edit', change);
    await alex.request(list + '/' + task.id + '/edit', change, 409);
    await alex.request(root + '/calendar/events', {
      kind: 'timed',
      title: 'Vår kväll',
      localStart: date + 'T18:00',
      timeZone: 'Europe/Stockholm',
      durationMinutes: 60,
      disambiguation: 'reject',
      category: 'activity',
      location: '',
      description: '',
      participantIds: [alex.user.id, sam.user.id],
    });
    for (const kind of exerciseKind.options) {
      const reflection = isReflection(kind);
      const draft = {
        kind,
        ...(reflection ? { definitionVersion: 1 } : {}),
        step: 3,
        expectedVersion: 0,
        complete: kind !== 'future',
        questions: [],
        entries: reflection
          ? definitions[1][kind].map((title) => ({
              title,
              meaning: 'Mitt svar',
              rating: 7,
            }))
          : [{ title: 'Min riktning' }],
        reflection: 'Privat tanke',
        nextAction: '',
      };
      const saved = await alex.request<{ id: string }>(privatePath, draft);
      if (kind === 'relationship') {
        const share = await alex.request<{ id: string }>(
          privatePath + '/' + saved.id + '/direct',
          {
            destinationWorkspaceId: w,
            recipientId: sam.user.id,
            expectedRecipientName: 'Sam',
            expectedAuthorName: 'Alex',
            fields: [{ key: 'trust', field: 'rating' }],
          },
        );
        await alex.request('/api/direct-exercises/' + share.id + '/revoke', {});
        await sam.request(root + '/exercises', {
          ...draft,
          entries: definitions[1].relationship.map((title) => ({ title })),
          complete: false,
          reflection: 'Gemensamt utkast',
        });
      }
    }
    priorCookie = alex.cookie;
  } finally {
    await api.app.close();
  }
  const handoffs = root + '/calendar/handoffs/2026-12-28';
  async function verify(url: string, hasHandoffs: boolean) {
    const { app } = await openApp(url, origin);
    try {
      const stale = await app.inject({
        url: '/api/overview',
        headers: { cookie: priorCookie },
      });
      assert.equal(stale.statusCode, 401);
      const alex = await client(app, 'Alex'),
        sam = await client(app, 'Sam');
      const personal =
        '/api/workspaces/' + alex.user.personalWorkspaceId + '/exercises';
      const history = await alex.request<{
        sessions: { kind: string; completedAt: string | null }[];
      }>(personal);
      assert.equal(history.sessions.length, 13);
      assert.equal(
        history.sessions.find((x) => x.kind === 'future')?.completedAt,
        null,
      );
      await sam.request(personal, undefined, 404);
      assert.deepEqual(
        (await sam.request<{ copies: unknown[] }>(root + '/exercises/direct'))
          .copies,
        [],
      );
      const joint = await sam.request<{ sessions: { reflection: string }[] }>(
        root + '/exercises',
      );
      assert.deepEqual(
        joint.sessions.map((x) => x.reflection),
        ['Gemensamt utkast'],
      );
      const { tasks } = await alex.request<{ tasks: Task[] }>(list);
      assert.equal(tasks.length, 52);
      assert(tasks.every((t) => t.assigneeId === sam.user.id));
      assert.equal(tasks.filter((t) => t.status === 'completed').length, 1);
      const view = await sam.request<{
        events: { participants: unknown[]; startAt: string }[];
      }>(root + '/calendar/view?from=2090-01-01&to=2090-01-08');
      assert.equal(view.events[0]?.participants.length, 2);
      assert.equal(view.events[0]?.startAt, '2090-01-02T17:00:00.000Z');
      if (hasHandoffs) {
        const { weeks } = await sam.request<{
          weeks: { version: number; slots: { assigneeId: string }[] }[];
        }>(handoffs);
        assert.equal(weeks[1]?.slots[0]?.assigneeId, sam.user.id);
        await sam.request(handoffs, { expectedVersion: 0, slots: [] }, 409);
      }
    } finally {
      await app.close();
    }
  }
  // A candidate that changes application data must not advance the installed schema.
  const before = await inspect(db.ownerUrl);
  await assert.rejects(
    db.upgrade(async (url) => {
      const copy = await openApp(url, origin);
      try {
        const owner = await client(copy.app, 'Alex');
        await owner.request(list, { title: 'Oväntad ändring i kopian' });
      } finally {
        await copy.app.close();
      }
    }),
    /Record verification failed: tasks/,
  );
  assert.deepEqual(await inspect(db.ownerUrl), before);
  console.log('Rejected changed candidate without upgrading the original');
  await db.upgrade((url) => verify(url, false));
  const live = await openApp(db.runtime, origin);
  try {
    const a = await client(live.app, 'Alex'),
      b = await client(live.app, 'Sam');
    await a.request(handoffs, {
      expectedVersion: 0,
      slots: [
        {
          date: '2027-01-01',
          kind: 'pickup',
          assigneeId: b.user.id,
          time: '16:00',
        },
      ],
    });
    priorCookie = a.cookie;
  } finally {
    await live.app.close();
  }
  await db.upgrade((url) => verify(url, true));
  console.log(
    'Verified 52 recurring tasks, event, handoff, 13 exercises, private access, revocation and stale edits',
  );
} finally {
  await db.stop();
}
