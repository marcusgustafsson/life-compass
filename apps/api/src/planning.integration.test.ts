import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { createGroupStore, withActor } from '@kompass/database/groups';
import { buildApp } from './app';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_planning_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
let testClient = 1;
let remoteAddress = '127.0.0.1';
beforeEach(() => {
  remoteAddress = '127.0.0.' + ++testClient;
});
let runtime: pg.Pool;
let migrationUrl: string;
let baselineGroup: string;
let legacyWorkspace: string;
let baselineArea: string;
let baselineAssessment: string;
let app: ReturnType<typeof buildApp>;
let store: ReturnType<typeof createGroupStore>;
const identities: Record<
  string,
  { id: string; personalWorkspaceId: string; cookie: string }
> = {};
async function migrateThrough(lastIndex: number) {
  const baseline = await mkdtemp(join(tmpdir(), 'kompass-pre-compass-'));
  try {
    await cp('packages/database/migrations', baseline, { recursive: true });
    const journalPath = join(baseline, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(journalPath, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= lastIndex,
    );
    await writeFile(journalPath, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: baseline });
  } finally {
    await rm(baseline, { recursive: true, force: true });
  }
}
beforeAll(async () => {
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  migrationUrl = url.toString();
  await migrateThrough(2);
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 3 });
  store = createGroupStore(runtime);
  app = buildApp({
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'development',
        origin,
        secret: 'fictional-secret-at-least-32-characters',
      },
    },
  });
  await app.ready();
  for (const person of ['alex', 'bea', 'outsider']) {
    const session = await app.inject('/api/session');
    const cookie = String(session.headers['set-cookie']).split(';')[0]!;
    const login = await app.inject({
      method: 'POST',
      url: '/api/development/accounts',
      headers: { cookie, origin, 'x-csrf-token': session.json().csrfToken },
      payload: { email: person + '@example.test', displayName: person },
    });
    expect(login.statusCode).toBe(200);
    const signed = String(login.headers['set-cookie']).split(';')[0]!;
    const account = (
      await app.inject({ url: '/api/session', headers: { cookie: signed } })
    ).json().user;
    identities[person] = { ...account, cookie: signed };
  }
  baselineGroup = await store.create(identities.alex!.id, 'Befintlig grupp');
  await migrateThrough(3);
  const area = await post('alex', path('alex'), item('Bevarat livsområde'));
  expect(area.statusCode).toBe(200);
  baselineArea = area.json().id;
  await migrateThrough(4);
  // Populate the actual v4 columns before the current API starts using v23 fields.
  baselineAssessment = await withActor(
    runtime,
    identities.alex!.id,
    async (c) => {
      const workspace = identities.alex!.personalWorkspaceId;
      const { rows } = await c.query(
        "INSERT INTO kompass.assessments(workspace_id,title,assessed_on) VALUES($1,'Bevarad reflektion','2026-01-01') RETURNING id",
        [workspace],
      );
      const id = rows[0].id;
      const entry = reflection(baselineArea);
      await c.query(
        "INSERT INTO kompass.assessment_entries(workspace_id,assessment_id,area_id,area_title,satisfaction,importance,desired,priority,reflection,improvement) VALUES($1,$2,$3,'Bevarat livsområde',$4,$5,$6,$7,$8,$9)",
        [
          workspace,
          id,
          baselineArea,
          entry.satisfaction,
          entry.importance,
          entry.desired,
          entry.priority,
          entry.reflection,
          entry.improvement,
        ],
      );
      return id;
    },
  );
  await migrateThrough(21);
  const a = identities.alex!;
  legacyWorkspace = (await store.list(a.id)).find(
    (g) => g.id === baselineGroup,
  )!.workspaceId;
  await withActor(runtime, a.id, async (c) => {
    await c.query(
      `INSERT INTO kompass.compass_items (workspace_id,kind,title,description,version) VALUES
       ($1,'mission','Första riktningen','Bevarad text',3),
       ($2,'mission','Alternativ A','A',1),
       ($2,'mission','Alternativ B','B',2)`,
      [a.personalWorkspaceId, legacyWorkspace],
    );
  });
  await migrateThrough(29);
  const legacy = identities.outsider!;
  await withActor(runtime, legacy.id, async (c) => {
    await c.query(
      `INSERT INTO kompass.exercise_sessions(workspace_id,kind,step,answers)
     VALUES($1,'mission',1,$2)`,
      [
        legacy.personalWorkspaceId,
        JSON.stringify({
          entries: [{ title: '' }],
          questions: ['Före', '', 'Oförändrat', '', 'Sist'],
          reflection: 'Privat före uppgradering',
          nextAction: '',
        }),
      ],
    );
  });
  await migrateDatabase(migrationUrl);
  await migrateDatabase(migrationUrl);
});
it('resumes a pre-0030 anonymous-version mission draft without shifting skipped answers after migration replay', async () => {
  const root =
    '/api/workspaces/' +
    identities.outsider!.personalWorkspaceId +
    '/exercises';
  const draft = (await get('outsider', root)).json().sessions[0];
  expect(draft.questions).toEqual(['Före', '', 'Oförändrat', '', 'Sist']);
  const saved = await post('outsider', root, {
    ...draft,
    expectedVersion: draft.version,
    entries: [{ title: 'Min riktning' }],
    step: 3,
    complete: true,
  });
  expect(saved.statusCode).toBe(200);
  expect(saved.json().questions).toEqual(draft.questions);
  expect(saved.json().reflection).toBe('Privat före uppgradering');
  expect((await get('alex', root)).statusCode).toBe(404);
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});
async function get(person: string, path = '/api/overview') {
  return app.inject({
    url: path,
    remoteAddress,
    headers: { cookie: identities[person]!.cookie },
  });
}

async function post(person: string, path: string, payload: object) {
  const cookie = identities[person]!.cookie;
  const session = await app.inject({
    url: '/api/session',
    remoteAddress,
    headers: { cookie },
  });
  return app.inject({
    method: 'POST',
    url: path,
    remoteAddress,
    headers: { cookie, origin, 'x-csrf-token': session.json().csrfToken },
    payload,
  });
}
const item = (title: string) => ({
  kind: 'area',
  title,
  description: 'Vad området betyder',
  desired: 'Mer utrymme',
  principles: 'Varsamhet',
});
const path = (person: string) =>
  '/api/workspaces/' + identities[person]!.personalWorkspaceId + '/compass';
it('creates, edits and archives independent compass content with optimistic conflict protection', async () => {
  const p = path('alex');
  expect((await get('alex', p)).statusCode).toBe(200);
  const created = await post('alex', p, item('Återhämtning'));
  expect(created.statusCode).toBe(200);
  const row = created.json();
  expect(row.version).toBe(1);
  const edited = await post('alex', p + '/' + row.id, {
    ...item('Vila'),
    archived: false,
    expectedVersion: 1,
  });
  expect(edited.statusCode).toBe(200);
  expect(edited.json().version).toBe(2);
  expect(
    (
      await post('alex', p + '/' + row.id, {
        ...item('Föråldrad'),
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await post('alex', p + '/' + row.id, {
        ...item('Vila'),
        archived: true,
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (await get('alex', p))
      .json()
      .items.find((x: { id: string }) => x.id === row.id).archived,
  ).toBe(true);
  expect((await get('bea', path('bea'))).json().items).toEqual([]);
});
it('rejects anonymous, unrelated, invalid and cross-workspace compass operations at API and database boundaries', async () => {
  const p = path('alex');
  expect((await app.inject(p)).statusCode).toBe(401);
  expect((await get('bea', p)).statusCode).toBe(404);
  expect((await post('bea', p, item('Otillåtet'))).statusCode).toBe(404);
  expect((await post('alex', p, { ...item(' ') })).statusCode).toBe(400);
  expect((await post('alex', p, { ...item('x'.repeat(81)) })).statusCode).toBe(
    400,
  );
  const created = await post('alex', p, item('Privat'));
  expect(created.statusCode).toBe(200);
  expect(
    (
      await post('bea', path('bea') + '/' + created.json().id, {
        ...item('Flytt'),
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    await withActor(
      runtime,
      identities.bea!.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.compass_items WHERE workspace_id=$1',
            [identities.alex!.personalWorkspaceId],
          )
        ).rowCount,
    ),
  ).toBe(0);
  await expect(
    withActor(runtime, identities.alex!.id, async (c) =>
      c.query('UPDATE kompass.compass_items SET workspace_id=$1 WHERE id=$2', [
        identities.bea!.personalWorkspaceId,
        created.json().id,
      ]),
    ),
  ).rejects.toThrow();
  expect(
    (await runtime.query('SELECT * FROM kompass.compass_items')).rowCount,
  ).toBe(0);
});
it('allows collaborative group edits but immediately rejects removed members and never exposes personal items', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(a.id, 'Gemensam riktning');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, g, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const group = (await store.list(a.id)).find((x) => x.id === g)!;
  const p = '/api/workspaces/' + group.workspaceId + '/compass';
  const created = await post('alex', p, item('Tillsammans'));
  expect(created.statusCode).toBe(200);
  const changed = await post('bea', p + '/' + created.json().id, {
    ...item('Vår tid'),
    archived: false,
    expectedVersion: 1,
  });
  expect(changed.statusCode).toBe(200);
  expect(JSON.stringify((await get('bea', p)).json())).not.toContain('Privat');
  await store.removeMember(a.id, g, b.id);
  expect((await get('bea', p)).statusCode).toBe(404);
  expect(
    (
      await post('bea', p + '/' + created.json().id, {
        ...item('Sen ändring'),
        archived: false,
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(404);
});

it('preserves existing accounts, groups and workspaces through the content upgrade and replay', async () => {
  await migrateDatabase(migrationUrl);
  for (const actor of Object.values(identities))
    expect((await store.profile(actor.id))?.personalWorkspaceId).toBe(
      actor.personalWorkspaceId,
    );
  expect(
    (await store.list(identities.alex!.id)).find((g) => g.id === baselineGroup)
      ?.name,
  ).toBe('Befintlig grupp');
  expect(
    (await get('alex', path('alex')))
      .json()
      .items.find((x: { id: string }) => x.id === baselineArea)?.title,
  ).toBe('Bevarat livsområde');
  expect(
    (
      await get(
        'alex',
        '/api/workspaces/' +
          identities.alex!.personalWorkspaceId +
          '/assessments',
      )
    )
      .json()
      .assessments.find((x: { id: string }) => x.id === baselineAssessment)
      ?.entries[0].areaTitle,
  ).toBe('Bevarat livsområde');
});

const reflection = (areaId: string) => ({
  areaId,
  satisfaction: 6,
  importance: 9,
  desired: 'Mer lugn',
  priority: 'En ledig kväll',
  reflection: 'Privata tankar',
  improvement: 'Lägga bort mobilen',
});
it('captures immutable assessment snapshots and rejects foreign, duplicate, archived or invalid areas', async () => {
  const p = path('alex'),
    w =
      '/api/workspaces/' +
      identities.alex!.personalWorkspaceId +
      '/assessments';
  const area = (await post('alex', p, item('Historiskt område'))).json();
  const input = {
    title: 'December',
    assessedOn: '2026-12-20',
    entries: [reflection(area.id)],
  };
  const created = await post('alex', w, input);
  expect(created.statusCode).toBe(200);
  const snapshot = created.json();
  expect(snapshot.entries[0].areaTitle).toBe('Historiskt område');
  await post('alex', p + '/' + area.id, {
    ...item('Nytt namn'),
    archived: true,
    expectedVersion: 1,
  });
  expect(
    (await get('alex', w))
      .json()
      .assessments.find((x: { id: string }) => x.id === snapshot.id),
  ).toEqual(snapshot);
  expect((await post('alex', w, input)).statusCode).toBe(400);
  const foreign = (await post('bea', path('bea'), item('Främmande'))).json();
  expect(
    (await post('alex', w, { ...input, entries: [reflection(foreign.id)] }))
      .statusCode,
  ).toBe(400);
  const active = (await post('alex', p, item('Aktivt'))).json();
  expect(
    (
      await post('alex', w, {
        ...input,
        entries: [reflection(active.id), reflection(active.id)],
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', w, {
        ...input,
        entries: [{ ...reflection(active.id), satisfaction: 11 }],
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', w, {
        ...input,
        assessedOn: '2026-02-30',
        entries: [reflection(active.id)],
      })
    ).statusCode,
  ).toBe(400);
  expect((await get('bea', w)).statusCode).toBe(404);
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('UPDATE kompass.assessments SET title=$1 WHERE id=$2', [
        'Ändring',
        snapshot.id,
      ]),
    ),
  ).rejects.toThrow();
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('DELETE FROM kompass.assessment_entries WHERE assessment_id=$1', [
        snapshot.id,
      ]),
    ),
  ).rejects.toThrow();
  await expect(
    withActor(runtime, identities.alex!.id, async (c) => {
      const fresh = (
        await c.query(
          "INSERT INTO kompass.assessments(workspace_id,title,assessed_on) VALUES($1,'FK test','2026-12-20') RETURNING id",
          [identities.alex!.personalWorkspaceId],
        )
      ).rows[0];
      return c.query(
        `INSERT INTO kompass.assessment_entries(workspace_id,assessment_id,area_id,area_title,satisfaction,importance) VALUES($1,$2,$3,'Fel',5,5)`,
        [identities.alex!.personalWorkspaceId, fresh.id, foreign.id],
      );
    }),
  ).rejects.toThrow(/foreign key/);
});
it('serializes compass edits with capture so entries retain a coherent area snapshot', async () => {
  const p = path('alex'),
    w =
      '/api/workspaces/' +
      identities.alex!.personalWorkspaceId +
      '/assessments';
  const first = (await post('alex', p, item('Före ändring'))).json();
  const [capture, edit] = await Promise.all([
    post('alex', w, {
      title: 'Samtidigt',
      assessedOn: '2026-12-20',
      entries: [reflection(first.id)],
    }),
    post('alex', p + '/' + first.id, {
      ...item('Efter ändring'),
      archived: false,
      expectedVersion: 1,
    }),
  ]);
  expect(capture.statusCode).toBe(200);
  expect(edit.statusCode).toBe(200);
  expect(['Före ändring', 'Efter ändring']).toContain(
    capture.json().entries[0].areaTitle,
  );
  const saved = capture.json();
  expect(
    (await get('alex', w))
      .json()
      .assessments.find((x: { id: string }) => x.id === saved.id),
  ).toEqual(saved);
});

it('prevents appending entries to an already submitted assessment through the runtime role', async () => {
  const p = path('alex'),
    w =
      '/api/workspaces/' +
      identities.alex!.personalWorkspaceId +
      '/assessments';
  const first = (await post('alex', p, item('Första området'))).json(),
    extra = (await post('alex', p, item('Senare område'))).json();
  const captured = await post('alex', w, {
    title: 'Låst reflektion',
    assessedOn: '2026-12-20',
    entries: [reflection(first.id)],
  });
  expect(captured.statusCode).toBe(200);
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(
        `INSERT INTO kompass.assessment_entries(workspace_id,assessment_id,area_id,area_title,satisfaction,importance) VALUES($1,$2,$3,'Senare område',5,5)`,
        [identities.alex!.personalWorkspaceId, captured.json().id, extra.id],
      ),
    ),
  ).rejects.toThrow();
});

it('publishes exactly selected personal fields as an immutable group copy without private source identifiers', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(b.id, 'Delningsgruppen'),
    token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(b.id, g, 'alex@example.test', token);
  await store.acceptInvitation(a.id, token);
  const destination = (await store.list(a.id)).find(
    (x) => x.id === g,
  )!.workspaceId;
  const area = (await post('alex', path('alex'), item('Valt område'))).json(),
    omitted = (await post('alex', path('alex'), item('Hemligt område'))).json();
  const source = (
    await post(
      'alex',
      '/api/workspaces/' + a.personalWorkspaceId + '/assessments',
      {
        title: 'Privat källrubrik',
        assessedOn: '2026-12-20',
        entries: [
          reflection(area.id),
          {
            ...reflection(omitted.id),
            reflection: 'Ska aldrig lämna min arbetsyta',
          },
        ],
      },
    )
  ).json();
  const endpoint =
    '/api/workspaces/' +
    a.personalWorkspaceId +
    '/assessments/' +
    source.id +
    '/share';
  const input = {
    destinationWorkspaceId: destination,
    title: 'Till gruppen',
    expectedAuthorName: 'alex',
    areaIds: [area.id],
    fields: ['satisfaction', 'desired'],
  };
  const published = await post('alex', endpoint, input);
  expect(published.statusCode).toBe(200);
  const copy = published.json();
  expect(copy.entries).toEqual([
    { areaTitle: 'Valt område', satisfaction: 6, desired: 'Mer lugn' },
  ]);
  expect(copy.authorId).toBe(a.id);
  expect(copy.authorName).toBe('alex');
  expect(copy.destinationName).toBe('Delningsgruppen');
  const read = await get('bea', '/api/workspaces/' + destination + '/shared');
  expect(read.statusCode).toBe(200);
  expect(read.json().copies).toContainEqual(copy);
  const serialized = JSON.stringify(read.json());
  for (const value of [
    source.id,
    a.personalWorkspaceId,
    area.id,
    omitted.id,
    'Privata tankar',
    'Hemligt område',
    'Privat källrubrik',
    'reflection',
    'improvement',
  ])
    expect(serialized).not.toContain(value);
  await post('alex', path('alex') + '/' + area.id, {
    ...item('Senare namn'),
    archived: true,
    expectedVersion: 1,
  });
  expect(
    (await get('bea', '/api/workspaces/' + destination + '/shared')).json()
      .copies,
  ).toContainEqual(copy);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('UPDATE kompass.shared_assessments SET title=$1 WHERE id=$2', [
        'Ändring',
        copy.id,
      ]),
    ),
  ).rejects.toThrow();
  expect(
    (await post('bea', '/api/published-assessments/' + copy.id + '/revoke', {}))
      .statusCode,
  ).toBe(404);
  expect(
    (await post('alex', endpoint, { ...input, fields: [] })).statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', endpoint, {
        ...input,
        destinationWorkspaceId: a.personalWorkspaceId,
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (await post('alex', endpoint, { ...input, areaIds: [randomUUID()] }))
      .statusCode,
  ).toBe(400);
  await store.removeMember(b.id, g, a.id);
  expect(
    (await get('alex', '/api/workspaces/' + destination + '/shared'))
      .statusCode,
  ).toBe(404);
  expect((await post('alex', endpoint, input)).statusCode).toBe(404);
  expect(
    (await get('alex', '/api/published-assessments')).json().copies,
  ).toContainEqual(copy);
  expect(
    (await get('outsider', '/api/published-assessments')).json().copies,
  ).toEqual([]);
  expect(
    (
      await post(
        'alex',
        '/api/published-assessments/' + copy.id + '/revoke',
        {},
      )
    ).statusCode,
  ).toBe(200);
  expect(
    (await get('bea', '/api/workspaces/' + destination + '/shared')).json()
      .copies,
  ).toEqual([]);
});
it('rejects publishing another person or a group assessment and forbids forged copy authors', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(a.id, 'Gemensam källa');
  const destination = (await store.list(a.id)).find(
    (x) => x.id === g,
  )!.workspaceId;
  const groupArea = (
    await post(
      'alex',
      '/api/workspaces/' + destination + '/compass',
      item('Gemensamt område'),
    )
  ).json();
  const source = (
    await post('alex', '/api/workspaces/' + destination + '/assessments', {
      title: 'Gruppens reflektion',
      assessedOn: '2026-12-20',
      entries: [reflection(groupArea.id)],
    })
  ).json();
  const input = {
    destinationWorkspaceId: destination,
    title: 'Kopia',
    expectedAuthorName: 'alex',
    areaIds: [groupArea.id],
    fields: ['reflection'],
  };
  expect(
    (
      await post(
        'alex',
        '/api/workspaces/' +
          destination +
          '/assessments/' +
          source.id +
          '/share',
        input,
      )
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        'bea',
        '/api/workspaces/' +
          a.personalWorkspaceId +
          '/assessments/' +
          baselineAssessment +
          '/share',
        input,
      )
    ).statusCode,
  ).toBe(404);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        "INSERT INTO kompass.shared_assessments(workspace_id,author_id,author_name,destination_name,title,assessed_on,entries) VALUES($1,$2,'Bea','Grupp','Otillåtet','2026-12-20','[{\"areaTitle\":\"Område\",\"satisfaction\":5}]')",
        [destination, b.id],
      ),
    ),
  ).rejects.toThrow();
});

it('requires a fresh sharing preview if the author profile changed before confirmation', async () => {
  const a = identities.alex!;
  const g = await store.create(a.id, 'Förhandsgranskning');
  const destination = (await store.list(a.id)).find(
    (x) => x.id === g,
  )!.workspaceId;
  const endpoint =
    '/api/workspaces/' +
    a.personalWorkspaceId +
    '/assessments/' +
    baselineAssessment +
    '/share';
  const input = {
    destinationWorkspaceId: destination,
    title: 'Vald kopia',
    areaIds: [baselineArea],
    fields: ['satisfaction'],
    expectedAuthorName: 'alex',
  };
  await post('alex', '/api/onboarding', { displayName: 'Nytt namn' });
  expect((await post('alex', endpoint, input)).statusCode).toBe(409);
  expect(
    (await get('alex', '/api/workspaces/' + destination + '/shared')).json()
      .copies,
  ).toEqual([]);
  const refreshed = await post('alex', endpoint, {
    ...input,
    expectedAuthorName: 'Nytt namn',
  });
  expect(refreshed.statusCode).toBe(200);
  expect(refreshed.json().authorName).toBe('Nytt namn');
  await post('alex', '/api/onboarding', { displayName: 'alex' });
});

it('isolates two personal wheels, an independent household assessment and a revocable score-only copy', async () => {
  const alex = identities.alex!,
    bea = identities.bea!;
  const group = await store.create(alex.id, 'Två perspektiv');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(alex.id, group, 'bea@example.test', token);
  await store.acceptInvitation(bea.id, token);
  const household = (await store.list(alex.id)).find(
    (g) => g.id === group,
  )!.workspaceId;
  const root = (id: string) => '/api/workspaces/' + id;
  const record = async (
    actor: string,
    id: string,
    value: number,
    title: string,
  ) => {
    const area = await post(actor, root(id) + '/compass', item('Återhämtning'));
    expect(area.statusCode).toBe(200);
    const payload = {
      title,
      assessedOn: '2026-12-22',
      entries: [
        {
          ...reflection(area.json().id),
          satisfaction: value,
          reflection: title + ' anteckning',
        },
      ],
    };
    const saved = await post(actor, root(id) + '/assessments', payload);
    expect(saved.statusCode).toBe(200);
    return { snapshot: saved.json(), payload };
  };
  const mine = await record(
    'alex',
    alex.personalWorkspaceId,
    3,
    'Min privata reflektion',
  );
  const yours = await record(
    'bea',
    bea.personalWorkspaceId,
    9,
    'Din privata reflektion',
  );
  const shared = root(household);
  expect(
    (await get('bea', shared + '/assessments')).json().assessments,
  ).toEqual([]);
  const ours = await record('bea', household, 8, 'Vår gemensamma reflektion');
  for (const [actor, other, privateRecord] of [
    ['alex', bea, yours],
    ['bea', alex, mine],
  ] as const) {
    const endpoint = root(other.personalWorkspaceId) + '/assessments';
    expect((await get(actor, endpoint)).statusCode).toBe(404);
    expect(
      (await post(actor, endpoint, privateRecord.payload)).statusCode,
    ).toBe(404);
    const combined = await get(actor);
    expect(combined.statusCode).toBe(200);
    expect(combined.body).toContain(household);
    for (const forbidden of [
      other.personalWorkspaceId,
      privateRecord.snapshot.title,
      privateRecord.snapshot.id,
    ])
      expect(combined.body).not.toContain(forbidden);
    expect(
      (await get(actor, shared + '/assessments')).json().assessments,
    ).toEqual([ours.snapshot]);
  }
  const copies = shared + '/shared';
  expect((await get('bea', copies)).json().copies).toEqual([]);
  const published = await post(
    'alex',
    root(alex.personalWorkspaceId) +
      '/assessments/' +
      mine.snapshot.id +
      '/share',
    {
      title: 'Delad reflektion',
      expectedAuthorName: 'alex',
      destinationWorkspaceId: household,
      areaIds: [mine.snapshot.entries[0].areaId],
      fields: ['satisfaction'],
    },
  );
  expect(published.statusCode).toBe(200);
  const received = await get('bea', copies);
  expect(received.json().copies).toHaveLength(1);
  expect(received.json().copies[0].entries).toEqual([
    { areaTitle: 'Återhämtning', satisfaction: 3 },
  ]);
  expect(received.body).not.toContain(mine.snapshot.title);
  expect(received.body).not.toContain(mine.snapshot.id);
  expect((await get('outsider', copies)).statusCode).toBe(404);
  const laterToken = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(
    alex.id,
    group,
    'outsider@example.test',
    laterToken,
  );
  expect((await get('outsider', copies)).statusCode).toBe(404);
  await store.acceptInvitation(identities.outsider!.id, laterToken);
  expect((await get('outsider', copies)).json()).toEqual(received.json());
  expect(
    (await get('outsider', root(alex.personalWorkspaceId) + '/assessments'))
      .statusCode,
  ).toBe(404);
  expect(
    (
      await post(
        'alex',
        '/api/published-assessments/' + published.json().id + '/revoke',
        {},
      )
    ).statusCode,
  ).toBe(200);
  expect((await get('bea', copies)).json().copies).toEqual([]);
  expect((await get('outsider', copies)).json().copies).toEqual([]);
  expect(
    (await get('bea', shared + '/assessments')).json().assessments,
  ).toEqual([ours.snapshot]);
  for (const [actor, owner, record] of [
    ['alex', alex, mine],
    ['bea', bea, yours],
  ] as const) {
    expect(
      (
        await get(actor, root(owner.personalWorkspaceId) + '/assessments')
      ).json().assessments,
    ).toContainEqual(record.snapshot);
  }
  await store.removeMember(alex.id, group, bea.id);
  expect((await get('bea', shared + '/assessments')).statusCode).toBe(404);
  expect(
    (await post('bea', shared + '/assessments', ours.payload)).statusCode,
  ).toBe(404);
  expect((await get('bea')).body).not.toContain(household);
});

it('preserves legacy missions through upgrade and replay without choosing between competing statements', async () => {
  await migrateDatabase(migrationUrl);
  const mine =
    '/api/workspaces/' + identities.alex!.personalWorkspaceId + '/mission';
  const current = await get('alex', mine);
  expect(current.statusCode).toBe(200);
  expect(current.json()).toEqual({
    mission: { title: 'Första riktningen', description: 'Bevarad text' },
  });
  expect((await get('alex', mine + '/history')).json().versions).toMatchObject([
    { version: 3, title: 'Första riktningen', recordedAt: null },
  ]);
  const group = '/api/workspaces/' + legacyWorkspace;
  expect((await get('alex', group + '/mission')).json()).toEqual({
    mission: null,
  });
  const candidates = (await get('alex', group + '/compass')).json().items;
  expect(candidates).toMatchObject([
    { title: 'Alternativ A', description: 'A', archived: true },
    { title: 'Alternativ B', description: 'B', archived: true },
  ]);
  for (const [index, row] of candidates.entries()) {
    const response = await post('alex', group + '/compass/' + row.id, {
      ...row,
      archived: false,
      expectedVersion: row.version,
    });
    expect(response.statusCode).toBe(index === 0 ? 200 : 409);
  }
  expect((await get('alex', group + '/mission')).json().mission.title).toBe(
    'Alternativ A',
  );
});

it('serializes competing mission writes, isolates history and protects snapshots from the runtime role', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(a.id, 'Gemensam riktning');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, g, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const workspace = (await store.list(a.id)).find(
    (row) => row.id === g,
  )!.workspaceId;
  const root = '/api/workspaces/' + workspace;
  const mission = root + '/mission',
    history = mission + '/history';
  const endpoint = root + '/compass';
  const input = {
    ...item('Lugnare vardag'),
    kind: 'mission',
    description: 'Tid tillsammans',
  };
  const created = await Promise.all(
    ['alex', 'bea'].map((person) => post(person, endpoint, input)),
  );
  expect(created.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const row = created.find((r) => r.statusCode === 200)!.json();
  const edit = {
    ...input,
    expectedVersion: 1,
    archived: false,
    title: 'Våra kvällar',
    description: 'En kväll i veckan',
  };
  expect((await post('bea', endpoint + '/' + row.id, edit)).statusCode).toBe(
    200,
  );
  expect((await post('alex', endpoint + '/' + row.id, edit)).statusCode).toBe(
    409,
  );
  const other = (await post('alex', endpoint, item('Annat'))).json();
  expect((await post('alex', endpoint + '/' + other.id, edit)).statusCode).toBe(
    409,
  );
  expect((await get('alex', mission)).json()).toEqual({
    mission: { title: edit.title, description: edit.description },
  });
  const versions = (await get('bea', history)).json().versions;
  expect(versions).toMatchObject([
    { version: 2, title: edit.title, recordedAt: expect.any(String) },
    {
      version: 1,
      title: input.title,
      description: input.description,
      desired: input.desired,
      principles: input.principles,
    },
  ]);
  for (const url of [mission, history]) {
    expect((await app.inject(url)).statusCode).toBe(401);
    expect((await get('outsider', url)).statusCode).toBe(404);
    expect(
      (await get('bea', url.replace(workspace, a.personalWorkspaceId)))
        .statusCode,
    ).toBe(404);
  }
  expect(
    (
      await withActor(runtime, identities.outsider!.id, (c) =>
        c.query(
          'SELECT * FROM kompass.mission_versions WHERE workspace_id=$1',
          [workspace],
        ),
      )
    ).rows,
  ).toEqual([]);
  for (const sql of [
    "UPDATE kompass.mission_versions SET title='Ändrad'",
    'DELETE FROM kompass.mission_versions',
    'INSERT INTO kompass.mission_versions DEFAULT VALUES',
  ])
    await expect(
      withActor(runtime, a.id, (c) => c.query(sql)),
    ).rejects.toMatchObject({ code: '42501' });
  await store.removeMember(a.id, g, b.id);
  expect((await get('bea', history)).statusCode).toBe(404);
  expect(
    (
      await post('bea', endpoint + '/' + row.id, {
        ...edit,
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await post('alex', endpoint + '/' + row.id, {
        ...edit,
        expectedVersion: 2,
        archived: true,
      })
    ).statusCode,
  ).toBe(200);
  expect((await get('alex', mission)).json()).toEqual({ mission: null });
  const archived = (await get('alex', history)).json().versions;
  expect(archived[0]).toMatchObject({ archived: true, version: 3 });
  expect(archived.slice(1)).toEqual(versions);
});

it('captures independent optional ratings, area definitions and notes without publishing extra text', async () => {
  const root = '/api/workspaces/' + identities.alex!.personalWorkspaceId;
  const area = (await post('alex', root + '/compass', item('Skogen'))).json();
  const create = (entry: object) =>
    post('alex', root + '/assessments', {
      title: 'Nytt perspektiv',
      assessedOn: '2090-10-12',
      entries: [{ areaId: area.id, ...entry }],
    });
  const r = await create({
    importance: 9,
    target: 8,
    working: 'Promenader',
    nextAction: 'Packa väskan',
  });
  expect(r.statusCode).toBe(200);
  const snapshot = r.json();
  expect(snapshot.entries[0]).toMatchObject({
    areaDescription: area.description,
    satisfaction: null,
    importance: 9,
    target: 8,
    working: 'Promenader',
    nextAction: 'Packa väskan',
  });
  const summary = root + '/assessments/latest';
  expect((await get('alex', summary)).json()).toEqual({
    latest: {
      assessedOn: '2090-10-12',
      entries: [
        { areaTitle: 'Skogen', satisfaction: null, importance: 9, target: 8 },
      ],
    },
  });
  expect((await get('bea', summary)).statusCode).toBe(404);
  expect((await app.inject(summary)).statusCode).toBe(401);
  const share = await post(
    'alex',
    root + '/assessments/' + snapshot.id + '/share',
    {
      title: 'Bara siffror',
      destinationWorkspaceId: legacyWorkspace,
      expectedAuthorName: 'alex',
      areaIds: [area.id],
      fields: ['importance', 'satisfaction'],
    },
  );
  expect(share.statusCode).toBe(200);
  expect(share.json().entries).toEqual([
    { areaTitle: 'Skogen', importance: 9 },
  ]);
  await post('alex', root + '/compass/' + area.id, {
    ...area,
    description: 'Annan betydelse',
    title: 'Skogsbad',
    expectedVersion: 1,
  });
  expect(
    (await get('alex', root + '/assessments')).json().assessments[0],
  ).toEqual(snapshot);
  for (const entry of [
    { target: 0 },
    { target: 11 },
    { target: 3.5 },
    { importance: 0 },
    { satisfaction: 0 },
    { working: '   ' },
    { nextAction: 'a'.repeat(2001) },
  ])
    expect((await create(entry)).statusCode).toBe(400);
  expect((await create({ reflection: 'Bara text' })).statusCode).toBe(200);
  const old = (await get('alex', root + '/assessments'))
    .json()
    .assessments.find((x: { id: string }) => x.id === baselineAssessment);
  expect(old.entries[0]).toMatchObject({
    areaDescription: null,
    target: null,
    satisfaction: 6,
  });
});

it('initializes nine areas once, checks order under lock and keeps snapshot positions after reorder', async () => {
  const a = identities.alex!;
  const group = await store.create(a.id, 'Ordning');
  const id = (await store.list(a.id)).find((g) => g.id === group)!.workspaceId;
  const root = '/api/workspaces/' + id;
  const defaults = root + '/areas/defaults',
    order = root + '/areas/order';
  expect((await get('alex', root + '/assessments/latest')).json()).toEqual({
    latest: null,
  });
  expect((await post('bea', defaults, {})).statusCode).toBe(404);
  const attempts = await Promise.all([
    post('alex', defaults, {}),
    post('alex', defaults, {}),
  ]);
  expect(attempts.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const rows = (await get('alex', root + '/compass')).json().items;
  expect(rows.map((x: { title: string }) => x.title)).toEqual([
    'Familj',
    'Parrelation',
    'Hälsa och välmående',
    'Karriär',
    'Ekonomi',
    'Upplevelser och resor',
    'Personlig utveckling',
    'Återhämtning och balans',
    'Vänner och sociala relationer',
  ]);
  const expected = rows.map((x: { id: string }) => x.id);
  const ordered = [...expected].reverse();
  expect((await post('bea', order, { expected, ordered })).statusCode).toBe(
    404,
  );
  expect(
    (
      await post('alex', order, {
        expected,
        ordered: [baselineArea, ...ordered.slice(1)],
      })
    ).statusCode,
  ).toBe(400);
  expect((await post('alex', order, { expected, ordered })).statusCode).toBe(
    200,
  );
  expect((await post('alex', order, { expected, ordered })).statusCode).toBe(
    409,
  );
  const saved = await post('alex', root + '/assessments', {
    title: 'Laget',
    assessedOn: '2026-12-10',
    entries: expected.map((areaId: string) => ({ areaId, target: 10 })),
  });
  expect(saved.statusCode).toBe(200);
  expect(saved.json().entries.map((x: { areaId: string }) => x.areaId)).toEqual(
    ordered,
  );
  expect(
    (await post('alex', order, { expected: ordered, ordered: expected }))
      .statusCode,
  ).toBe(200);
  expect(
    (await get('alex', root + '/assessments')).json().assessments[0],
  ).toEqual(saved.json());
});

it('shares only selected fields per area, rejects ambiguous requests and isolates group copies', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(a.id, 'Perspektiv');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, g, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const dest = (await store.detail(a.id, g))!.workspaceId;
  const root = '/api/workspaces/' + a.personalWorkspaceId;
  const areas = await Promise.all(
    ['Resor', 'Balans'].map(
      async (name) =>
        (await post('alex', root + '/compass', item(name))).json().id,
    ),
  );
  const saved = await post('alex', root + '/assessments', {
    title: 'Bara för mig',
    assessedOn: '2026-12-01',
    entries: areas.map((areaId) => ({
      ...reflection(areaId),
      target: 9,
      working: 'Fungerar',
      nextAction: 'Mitt steg',
    })),
  });
  const url = root + '/assessments/' + saved.json().id + '/share';
  const selections = [
    { areaId: areas[0], fields: ['target', 'satisfaction'] },
    { areaId: areas[1], fields: ['working', 'nextAction'] },
  ];
  const input = {
    title: 'Våra samtal',
    expectedAuthorName: 'alex',
    destinationWorkspaceId: dest,
    selections,
  };
  const r = await post('alex', url, input);
  expect(r.statusCode).toBe(200);
  expect(r.json().entries).toEqual([
    { areaTitle: 'Balans', working: 'Fungerar', nextAction: 'Mitt steg' },
    { areaTitle: 'Resor', target: 9, satisfaction: 6 },
  ]);
  const copies = '/api/workspaces/' + dest + '/shared';
  const visible = await get('bea', copies);
  expect(visible.json().copies).toEqual([r.json()]);
  for (const privateText of [
    areas[0],
    areas[1],
    saved.json().id,
    'Bara för mig',
    'Privata tankar',
    'Mer lugn',
    'Vad området betyder',
  ])
    expect(visible.body).not.toContain(privateText);
  expect((await get('outsider', copies)).statusCode).toBe(404);
  expect(
    (await get('alex', '/api/workspaces/' + legacyWorkspace + '/shared')).body,
  ).not.toContain(r.json().id);
  for (const invalid of [
    { selections: [] },
    { selections: [selections[0], selections[0]] },
    { fields: ['importance'], areaIds: areas },
    { selections: [{ areaId: areas[0], fields: ['working', 'working'] }] },
    { selections: [{ areaId: areas[0], fields: ['areaDescription'] }] },
    { selections: [{ areaId: baselineArea, fields: ['target'] }] },
  ])
    expect((await post('alex', url, { ...input, ...invalid })).statusCode).toBe(
      400,
    );
  expect((await post('bea', url, input)).statusCode).toBe(404);
  await store.removeMember(a.id, g, b.id);
  expect((await get('bea', copies)).statusCode).toBe(404);
  expect(
    (
      await post(
        'alex',
        '/api/published-assessments/' + r.json().id + '/revoke',
        {},
      )
    ).statusCode,
  ).toBe(200);
  expect((await get('alex', copies)).json().copies).toEqual([]);
});

const exerciseDraft = {
  kind: 'value',
  step: 2,
  questions: [],
  reflection: 'Privat tanke',
  nextAction: 'Mitt nästa steg',
  entries: [
    {
      title: 'Närvaro',
      important: true,
      meaning: 'Min privata förklaring',
      action: 'Lägg bort mobilen',
    },
    { title: 'Glädje', important: false },
  ],
  expectedVersion: 0,
  complete: false,
};
it('resumes versioned exercises, rejects competing edits and freezes history independently of the compass', async () => {
  const a = identities.alex!,
    root = '/api/workspaces/' + a.personalWorkspaceId,
    path = root + '/exercises';
  const before = (await get('alex', root + '/compass')).json();
  const initial = await post('alex', path, exerciseDraft);
  expect(initial.statusCode).toBe(200);
  const draft = initial.json();
  expect(draft).toMatchObject({ version: 1, step: 2, completedAt: null });
  expect((await get('alex', path)).json().sessions).toContainEqual(draft);
  expect((await get('bea', path)).statusCode).toBe(404);
  expect((await post('bea', path, exerciseDraft)).statusCode).toBe(404);
  expect((await post('alex', path, exerciseDraft)).statusCode).toBe(409);
  const complete = {
    ...exerciseDraft,
    id: draft.id,
    expectedVersion: 1,
    step: 3,
    complete: true,
  };
  const attempts = await Promise.all([
    post('alex', path, complete),
    post('alex', path, complete),
  ]);
  expect(attempts.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const saved = attempts.find((r) => r.statusCode === 200)!.json();
  expect(saved.completedAt).toBeTruthy();
  expect(
    (await post('alex', path, { ...complete, expectedVersion: 2 })).statusCode,
  ).toBe(409);
  expect(
    (await post('alex', path, { ...exerciseDraft, reflection: 'Senare' }))
      .statusCode,
  ).toBe(200);
  expect((await get('alex', path)).json().sessions).toContainEqual(saved);
  expect((await get('alex', root + '/compass')).json()).toEqual(before);
  await expect(
    withActor(runtime, a.id, (c) =>
      c
        .query('UPDATE kompass.exercise_sessions SET step=1 WHERE id=$1', [
          saved.id,
        ])
        .then((r) => r.rowCount),
    ),
  ).resolves.toBe(0);
  for (const bad of [
    { entries: [], step: 3, complete: true },
    { entries: [{ title: 'Hej' }, { title: ' hej ' }] },
    { step: 4 },
    { kind: 'other' },
    { kind: 'mission', entries: exerciseDraft.entries },
  ])
    expect(
      (await post('alex', path, { ...exerciseDraft, ...bad })).statusCode,
    ).toBe(400);
});
it('projects only chosen completed results, isolates shared drafts and permits author revocation after leaving', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(b.id, 'Samtal');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(b.id, g, 'alex@example.test', token);
  await store.acceptInvitation(a.id, token);
  const dest = (await store.detail(b.id, g))!.workspaceId;
  const path = (w: string) => '/api/workspaces/' + w + '/exercises';
  const mine = path(a.personalWorkspaceId),
    group = path(dest);
  const draft = await post('alex', mine, {
    ...exerciseDraft,
    kind: 'role',
    entries: [{ title: 'Mentor' }],
  });
  expect(draft.statusCode).toBe(200);
  const share = {
    destinationWorkspaceId: dest,
    expectedAuthorName: 'alex',
    indexes: [0],
  };
  expect(
    (await post('alex', mine + '/' + draft.json().id + '/share', share))
      .statusCode,
  ).toBe(404);
  const saved = await post('alex', mine, {
    ...exerciseDraft,
    kind: 'mission',
    questions: ['Hemligt'],
    entries: [{ title: 'Lyssna', meaning: 'Var nyfiken' }],
    complete: true,
    step: 3,
  });
  const publish = mine + '/' + saved.json().id + '/share';
  expect((await post('bea', publish, share)).statusCode).toBe(404);
  expect(
    (await post('alex', publish, { ...share, indexes: [1] })).statusCode,
  ).toBe(400);
  expect(
    (await post('alex', publish, { ...share, expectedAuthorName: 'annan' }))
      .statusCode,
  ).toBe(409);
  const r = await post('alex', publish, share);
  expect(r.statusCode).toBe(200);
  expect(r.json().results).toEqual(['Lyssna\nVar nyfiken']);
  const received = await get('bea', group);
  expect(received.json().copies).toEqual([r.json()]);
  for (const secret of [
    'Hemligt',
    'Privat tanke',
    'Mitt nästa steg',
    saved.json().id,
  ])
    expect(received.body).not.toContain(secret);
  const shared = await post('alex', group, exerciseDraft);
  expect(shared.statusCode).toBe(200);
  const resume = {
    ...exerciseDraft,
    id: shared.json().id,
    expectedVersion: 1,
    step: 3,
    complete: true,
  };
  expect((await post('bea', group, resume)).statusCode).toBe(200);
  expect(
    (await post('bea', group + '/' + resume.id + '/share', share)).statusCode,
  ).toBe(400);
  const revoke = '/api/published-exercises/' + r.json().id + '/revoke';
  expect((await post('bea', revoke, {})).statusCode).toBe(404);
  await store.removeMember(b.id, g, a.id);
  expect((await get('alex', group)).statusCode).toBe(404);
  expect((await post('alex', group, exerciseDraft)).statusCode).toBe(404);
  expect((await post('alex', publish, share)).statusCode).toBe(404);
  expect((await get('alex', mine)).json().copies).toContainEqual(r.json());
  expect((await post('alex', revoke, {})).statusCode).toBe(200);
  expect((await get('bea', group)).json().copies).toEqual([]);
});

it('checks time references against the workspace, preserves historical importance and limits publications', async () => {
  const a = identities.alex!,
    mine = '/api/workspaces/' + a.personalWorkspaceId;
  const area = (
    await post('alex', mine + '/compass', item('Återhämtning'))
  ).json();
  const wheel = (
    await post('alex', mine + '/assessments', {
      title: 'Inte publik',
      assessedOn: '2099-12-01',
      entries: [{ areaId: area.id, importance: 9, reflection: 'Dagbok' }],
    })
  ).json();
  const path = mine + '/exercises';
  const list = await get('alex', path);
  const reference = {
    assessmentId: wheel.id,
    areaId: area.id,
    assessedOn: '2099-12-01',
    importance: 9,
  };
  expect(list.json().timeAreas).toEqual([
    { title: 'Återhämtning', ...reference },
  ]);
  expect(list.body).not.toContain('Dagbok');
  const data = {
    ...exerciseDraft,
    kind: 'time',
    complete: true,
    step: 3,
    entries: [
      {
        title: 'Återhämtning',
        hours: '1,5',
        idealHours: '3',
        wheel: reference,
      },
    ],
  };
  const group = '/api/workspaces/' + legacyWorkspace + '/exercises';
  expect((await post('alex', group, data)).statusCode).toBe(400);
  expect(
    (
      await post('alex', path, {
        ...data,
        entries: [
          { title: 'Återhämtning', wheel: { ...reference, importance: 1 } },
        ],
      })
    ).statusCode,
  ).toBe(400);
  const saved = await post('alex', path, data);
  expect(saved.statusCode).toBe(200);
  await post('alex', mine + '/assessments', {
    title: 'Senare',
    assessedOn: '2099-12-02',
    entries: [{ areaId: area.id, importance: 4 }],
  });
  const updated = (await get('alex', path)).json();
  expect(updated.timeAreas[0].importance).toBe(4);
  expect(updated.sessions).toContainEqual(saved.json());
  const copy = await post('alex', path + '/' + saved.json().id + '/share', {
    destinationWorkspaceId: legacyWorkspace,
    expectedAuthorName: 'alex',
    indexes: [0],
  });
  expect(copy.json().results).toEqual(['Återhämtning']);
  expect(copy.body).not.toContain(wheel.id);
  expect(copy.body).not.toContain('1,5');
  for (const kind of ['energy', 'ideal', 'future']) {
    const res = await post('alex', group, {
      ...data,
      kind,
      entries: [
        {
          title: kind === 'future' ? 'Om 5 år' : 'Vardag',
          aspiration: 'Börja odla',
          action: 'Plantera',
        },
      ],
    });
    expect(res.statusCode).toBe(200);
    expect((await get('alex', group)).json().sessions).toContainEqual(
      res.json(),
    );
  }
  expect((await get('alex', group + '/aspirations')).json()).toEqual([
    { title: 'Om 5 år', aspiration: 'Börja odla' },
  ]);
  expect((await get('bea', group + '/aspirations')).statusCode).toBe(404);
  expect((await get('alex', path + '/aspirations')).json()).toEqual([]);
});

it('never silently widens a directed audience to a group', async () => {
  const root = '/api/workspaces/' + identities.alex!.personalWorkspaceId;
  const area = (await post('alex', root + '/compass', item('Skogen'))).json();
  const saved = (
    await post('alex', root + '/assessments', {
      title: 'Bara privat',
      assessedOn: '2026-12-01',
      entries: [reflection(area.id)],
    })
  ).json();
  const input = {
    title: 'Kopia',
    expectedAuthorName: 'alex',
    destinationWorkspaceId: legacyWorkspace,
    selections: [{ areaId: area.id, fields: ['satisfaction'] }],
    recipientId: identities.bea!.id,
  };
  expect(
    (await post('alex', root + '/assessments/' + saved.id + '/share', input))
      .statusCode,
  ).toBe(400);
});

it('limits directed wheels to a live pair, selected fields and author revocation', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    third = identities.outsider!;
  const g = await store.create(a.id, 'Vår familj');
  async function invite(person: string) {
    const token = randomUUID().replaceAll('-', '').repeat(2);
    await store.createInvitation(a.id, g, person + '@example.test', token);
    await store.acceptInvitation(identities[person]!.id, token);
  }
  await invite('bea');
  const dest = (await store.detail(a.id, g))!.workspaceId;
  const root = '/api/workspaces/' + a.personalWorkspaceId;
  const area = (
    await post('alex', root + '/compass', item('Tid i naturen'))
  ).json();
  const saved = (
    await post('alex', root + '/assessments', {
      title: 'Bara privat',
      assessedOn: '2026-12-01',
      entries: [{ ...reflection(area.id), nextAction: 'Mitt steg' }],
    })
  ).json();
  const url = root + '/assessments/' + saved.id + '/share-direct';
  const input = {
    title: 'Samtal',
    expectedAuthorName: 'alex',
    destinationWorkspaceId: dest,
    selections: [{ areaId: area.id, fields: ['satisfaction'] }],
  };
  const data = { ...input, recipientId: b.id, expectedRecipientName: 'bea' };
  const group = '/api/workspaces/' + dest;
  const verifyDirection = async () => {
    for (const path of ['/annual-ideas', '/history/2026']) {
      const response = await get('bea', group + path);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
    }
    expect((await get('bea', root + '/annual-ideas')).statusCode).toBe(404);
    const own = await get('alex', root + '/annual-ideas');
    expect(own.json()).toContainEqual({
      kind: 'wheel',
      text: 'Mitt steg',
      context: 'Tid i naturen · 2026-12-01',
      goalId: null,
    });
    expect(own.body).not.toContain('Privata tankar');
  };
  const direct = group + '/direct-wheels';
  const sent = root + '/direct-wheels';
  const publish = () => post('alex', url, data);
  const result = await publish();
  await verifyDirection();
  expect(result.statusCode).toBe(200);
  expect(result.json().entries).toEqual([
    { areaTitle: 'Tid i naturen', satisfaction: 6 },
  ]);
  for (const secret of [
    area.id,
    saved.id,
    'Bara privat',
    'Privata tankar',
    'Mitt steg',
  ])
    expect(result.body).not.toContain(secret);
  expect((await get('outsider', direct)).statusCode).toBe(404);
  for (const recipientId of [a.id, third.id])
    expect((await post('alex', url, { ...data, recipientId })).statusCode).toBe(
      404,
    );
  expect((await post('alex', url, input)).statusCode).toBe(400);
  expect((await post('bea', url, data)).statusCode).toBe(404);
  expect(
    (await post('alex', url, { ...data, expectedRecipientName: 'Nytt namn' }))
      .statusCode,
  ).toBe(409);
  await invite('outsider');
  for (const [person, path] of [
    ['bea', direct],
    ['alex', direct],
    ['alex', sent],
  ] as const)
    expect((await get(person, path)).json().copies).toEqual([result.json()]);
  expect((await get('bea', sent)).statusCode).toBe(404);
  const revoke = '/api/direct-wheels/' + result.json().id + '/revoke';
  for (const person of ['bea', 'outsider'])
    expect((await post(person, revoke, {})).statusCode).toBe(404);
  expect((await get('outsider', direct)).json().copies).toEqual([]);
  expect((await get('bea', group + '/shared')).json().copies).toEqual([]);
  expect((await get('alex', '/api/published-assessments')).body).not.toContain(
    result.json().id,
  );
  await withActor(runtime, third.id, async (c) =>
    expect(
      (await c.query('SELECT * FROM kompass.directed_assessments')).rows,
    ).toEqual([]),
  );
  await withActor(runtime, b.id, async (c) =>
    expect(
      (await c.query('DELETE FROM kompass.directed_assessments')).rowCount,
    ).toBe(0),
  );
  expect((await post('alex', revoke, {})).statusCode).toBe(200);
  await verifyDirection();
  expect((await get('bea', direct)).json().copies).toEqual([]);
  expect((await publish()).statusCode).toBe(200);
  await store.removeMember(a.id, g, b.id);
  expect((await get('alex', sent)).json().copies).toEqual([]);
  await invite('bea');
  expect((await get('bea', direct)).json().copies).toEqual([]);
});

it('separates private and joint relationship histories and only discloses selected answers to one member', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    other = identities.outsider!;
  const g = await store.create(a.id, 'Tillsammans');
  const invite = async (person: string) => {
    const token = randomUUID().replaceAll('-', '').repeat(2);
    await store.createInvitation(a.id, g, person + '@example.test', token);
    await store.acceptInvitation(identities[person]!.id, token);
  };
  await invite('bea');
  const dest = (await store.detail(a.id, g))!.workspaceId;
  const root = '/api/workspaces/' + a.personalWorkspaceId + '/exercises',
    joint = '/api/workspaces/' + dest + '/exercises';
  const draft = {
    kind: 'relationship',
    definitionVersion: 1,
    step: 1,
    expectedVersion: 0,
    complete: false,
    questions: ['Jättefint', 'Mer egentid', 'Fredag'],
    entries: [
      'communication',
      'closeness',
      'trust',
      'appreciation',
      'time',
      'teamwork',
      'relief',
      'experiences',
    ].map((title) => ({ title, meaning: 'Bara mina ord', rating: 7 })),
    reflection: 'Hemlig tanke',
    nextAction: 'Privat handling',
  };
  const paused = await post('alex', root, draft);
  expect(paused.statusCode).toBe(200);
  const id = paused.json().id;
  const share = root + '/' + id + '/direct';
  const data = {
    destinationWorkspaceId: dest,
    recipientId: b.id,
    expectedRecipientName: 'bea',
    expectedAuthorName: 'alex',
    fields: [{ key: 'trust', field: 'rating' }],
  };
  expect((await post('alex', share, data)).statusCode).toBe(404);
  expect((await get('bea', root)).statusCode).toBe(404);
  expect((await get('bea', joint)).json().sessions).toEqual([]);
  const done = { ...draft, id, expectedVersion: 1, step: 3, complete: true };
  expect((await post('bea', root, done)).statusCode).toBe(404);
  expect((await post('alex', root, done)).statusCode).toBe(200);
  expect((await post('alex', root, done)).statusCode).toBe(409);
  const { fields: chosen, ...destination } = data;
  expect(
    (
      await post('alex', share, {
        ...destination,
        fields: [...chosen, ...chosen],
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', share, {
        ...data,
        fields: [{ key: 'reflection', field: 'text' }],
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (await post('alex', share, { ...data, expectedRecipientName: 'Fel' }))
      .statusCode,
  ).toBe(409);
  for (const recipientId of [a.id, other.id])
    expect(
      (await post('alex', share, { ...data, recipientId })).statusCode,
    ).toBe(404);
  expect(
    (
      await post('alex', root + '/' + id + '/share', {
        destinationWorkspaceId: dest,
        expectedAuthorName: 'alex',
        indexes: [0],
      })
    ).statusCode,
  ).toBe(400);
  const saved = await post('alex', share, data);
  expect(saved.statusCode).toBe(200);
  expect(saved.json().fields).toEqual([
    { key: 'trust', field: 'rating', value: 7 },
  ]);
  const list = joint + '/direct';
  expect((await get('outsider', list)).statusCode).toBe(404);
  await invite('outsider');
  const received = await get('bea', list);
  expect(received.json().copies).toEqual([saved.json()]);
  for (const secret of [
    'Bara mina ord',
    ...draft.questions,
    id,
    draft.reflection,
    draft.nextAction,
  ])
    expect(received.body).not.toContain(secret);
  expect((await get('bea', joint)).body).not.toContain(saved.json().id);
  expect((await get('outsider', list)).json().copies).toEqual([]);
  expect((await get('alex', root + '/direct')).json().copies).toEqual([
    saved.json(),
  ]);
  await withActor(runtime, other.id, async (c) =>
    expect(
      (await c.query('SELECT * FROM kompass.directed_exercises')).rows,
    ).toEqual([]),
  );
  const jointDraft = {
    ...draft,
    questions: [],
    entries: draft.entries.map((e) => ({ title: e.title })),
    nextAction: 'Promenad på söndag',
    reflection: 'Vi lyssnar',
    step: 3,
    complete: true,
  };
  const agreed = await post('bea', joint, jointDraft);
  expect(agreed.statusCode).toBe(200);
  expect(
    (await post('alex', joint + '/' + agreed.json().id + '/direct', data))
      .statusCode,
  ).toBe(400);
  const revoke = '/api/direct-exercises/' + saved.json().id + '/revoke';
  for (const who of ['bea', 'outsider'])
    expect((await post(who, revoke, {})).statusCode).toBe(404);
  expect((await post('alex', revoke, {})).statusCode).toBe(200);
  expect((await get('bea', list)).json().copies).toEqual([]);
  expect((await get('alex', joint)).json().sessions).toEqual([agreed.json()]);
  const appreciation = await post('alex', share, {
    ...data,
    fields: [{ key: 'thanks', field: 'text' }],
  });
  expect(appreciation.statusCode).toBe(200);
  expect(appreciation.json().fields).toEqual([
    { key: 'thanks', field: 'text', value: 'Jättefint' },
  ]);
  expect(
    (
      await post('alex', share, {
        ...data,
        fields: [{ key: 'thanks', field: 'rating' }],
      })
    ).statusCode,
  ).toBe(400);
  const text = await post('alex', share, {
    ...data,
    fields: [{ key: 'trust', field: 'text' }],
  });
  expect(text.json().fields).toEqual([
    { key: 'trust', field: 'text', value: 'Bara mina ord' },
  ]);
  await store.removeMember(a.id, g, b.id);
  await invite('bea');
  expect((await get('bea', list)).json().copies).toEqual([]);
});
