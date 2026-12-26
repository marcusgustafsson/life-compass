import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import { dream, dreamView, type Dream } from '@kompass/contracts/direction';
import type { Session } from '@kompass/contracts/accounts';
import { PageHeading } from '../page-help';
import {
  WorkspaceFrame,
  SaveForm,
  styles,
  useEditor,
} from '../planning/shared';
import { api } from '../account/api';
import { a } from '../planning/annual-messages';
import { ScopedData } from './scope';
import { d } from './messages';
import css from './direction.module.css';

export function DreamsPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <ScopedData
          scope={{ workspace: id, actor: session.user!.id }}
          path="dreams"
          schema={dreamView}
        >
          {(data, refresh) => (
            <Dreams id={id} session={session} data={data} refresh={refresh} />
          )}
        </ScopedData>
      )}
    </WorkspaceFrame>
  );
}
type View = ReturnType<typeof dreamView.parse>;
type Draft = { id: string; old?: Dream; confirm?: boolean };
function Dreams({
  id,
  session,
  data,
  refresh,
}: {
  id: string;
  session: Session;
  data: View;
  refresh: () => Promise<View>;
}) {
  const root = '/workspaces/' + id,
    ref = useRef<HTMLButtonElement>(null);
  const editor = useEditor<Draft>(),
    draft = editor.value,
    old = draft?.old;
  const [archives, setArchives] = useState(false);
  const reload = async () => {
    const latest = await refresh();
    const item = latest.dreams.find((v) => v.id === draft?.id);
    if (item) editor.replace({ id: item.id, old: item });
  };
  const save = async (path: string, body: object) => {
    await api('/api' + root + '/dreams' + path, dream, {
      method: 'POST',
      csrf: session.csrfToken,
      body,
    });
    editor.finish();
    await refresh();
  };
  const choices = (
    label: string,
    name: string,
    options: View['goals'],
    selected?: string | null,
  ) => (
    <Select label={label} name={name} defaultValue={selected ?? ''}>
      <option value="">{d.none}</option>
      {options
        .filter((x) => !x.archived || selected === x.id)
        .map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
            {x.archived ? ' · ' + d.archived : ''}
          </option>
        ))}
    </Select>
  );
  const linked = (
    label: string,
    path: string,
    option?: View['goals'][number],
  ) =>
    option && (
      <p>
        <Link to={root + path}>
          {label} · {option.title}
          {option.archived ? ' · ' + d.archived : ''}
        </Link>
      </p>
    );
  return (
    <>
      <PageHeading firstStep={ref}>{d.dreams}</PageHeading>
      <p className={styles.lead}>{d.intro}</p>
      <div className={css.vision}>
        {data.visions.length > 0 && <h2>{d.vision}</h2>}
        {data.visions.map((v, i) => (
          <p key={i}>{v}</p>
        ))}
        <div className={styles.actions}>
          <Link to={root + '/compass'}>{d.compass}</Link>
          <Link to={root + '/year/' + new Date().getFullYear()}>
            {d.annual}
          </Link>
        </div>
      </div>
      <p>{id === session.user!.personalWorkspaceId ? d.private : d.shared}</p>
      {draft ? (
        <section className={styles.card}>
          <h2>{draft.confirm ? old?.title : old ? d.edit : d.new}</h2>
          <SaveForm
            key={draft.id + '-' + old?.version + '-' + draft.confirm}
            label={draft.confirm ? d.confirm : d.save}
            reload={reload}
            secondary={
              <Button type="button" onClick={() => editor.open(undefined)}>
                {a.cancel}
              </Button>
            }
            action={async (form) => {
              if (old && draft.confirm)
                return save('/' + draft.id + '/goal', {
                  expectedVersion: old.version,
                });
              const fields = {
                title: form.get('title'),
                motivation: form.get('motivation'),
                goalId: form.get('goalId') || null,
                savingsId: form.get('savingsId') || null,
              };
              return old
                ? save('/' + draft.id + '/edit', {
                    ...fields,
                    expectedVersion: old.version,
                    archived: old.archived,
                  })
                : save('', { id: draft.id, ...fields });
            }}
          >
            {draft.confirm ? (
              <p>{d.confirmHint}</p>
            ) : (
              <>
                <Field
                  name="title"
                  label={d.name}
                  required
                  maxLength={80}
                  defaultValue={old?.title ?? ''}
                />
                <Textarea
                  name="motivation"
                  label={d.why}
                  maxLength={2000}
                  defaultValue={old?.motivation ?? ''}
                />
                {choices(d.goal, 'goalId', data.goals, old?.goalId)}
                {choices(d.saving, 'savingsId', data.savings, old?.savingsId)}
              </>
            )}
          </SaveForm>
        </section>
      ) : (
        <div className={styles.actions}>
          <Button
            ref={ref}
            onClick={() => editor.open({ id: crypto.randomUUID() })}
          >
            {d.new}
          </Button>
          {data.dreams.some((v) => v.archived) && (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={archives}
                onChange={(e) => setArchives(e.target.checked)}
              />
              {d.archives}
            </label>
          )}
        </div>
      )}
      {!data.dreams.length && !draft && <p>{d.empty}</p>}
      <div className={css.grid}>
        {data.dreams
          .filter((v) => !v.archived || archives)
          .map((v) => (
            <article key={v.id} aria-label={v.title} className={styles.card}>
              <h2>{v.title}</h2>
              {v.archived && <p>{d.archived}</p>}
              <p className={styles.text}>{v.motivation}</p>
              {linked(
                d.goal,
                '/goals',
                data.goals.find((x) => x.id === v.goalId),
              )}
              {linked(
                d.saving,
                '/finance/planning',
                data.savings.find((x) => x.id === v.savingsId),
              )}
              {!draft && (
                <div className={styles.actions}>
                  {!v.archived && !v.goalId && (
                    <Button
                      onClick={() =>
                        editor.open({ id: v.id, old: v, confirm: true })
                      }
                    >
                      {d.convert}
                    </Button>
                  )}
                  <Button onClick={() => editor.open({ id: v.id, old: v })}>
                    {d.edit}
                  </Button>
                  <SaveForm
                    key={v.version}
                    label={v.archived ? d.restore : d.archive}
                    reload={reload}
                    action={() =>
                      save('/' + v.id + '/edit', {
                        title: v.title,
                        motivation: v.motivation,
                        goalId: v.goalId,
                        savingsId: v.savingsId,
                        expectedVersion: v.version,
                        archived: !v.archived,
                      })
                    }
                  />
                </div>
              )}
            </article>
          ))}
      </div>
    </>
  );
}
