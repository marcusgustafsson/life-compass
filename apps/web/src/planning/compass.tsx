import { PageHeading } from '../page-help';
import { Link, useSearchParams } from 'react-router';
import type { WorkspaceView } from '../workspace-navigation';
import { Exercises } from './exercises';
import { x } from './exercise-messages';
import exerciseCss from './exercise.module.css';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  compassSchema,
  compassItem,
  itemKind,
  type CompassItem,
} from '@kompass/contracts/planning';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import {
  WorkspaceFrame,
  ReadError,
  SaveForm,
  useEditor,
  styles,
} from './shared';
import { m, missionMessages as text } from './messages';
import { Icon } from '../ui/icon';
import { MissionHistory, missionKey } from './mission';
import css from './mission.module.css';
export function CompassPage({
  relationship = false,
  session,
  view,
}: {
  session: Session;
  view: WorkspaceView;
  relationship?: boolean;
}) {
  const [params] = useSearchParams();
  return (
    <WorkspaceFrame session={session}>
      {(id) =>
        relationship || params.get('exercises') === '1' ? (
          <Exercises
            relationship={relationship}
            key={session.user!.id + id + String(relationship)}
            id={id}
            session={session}
            view={view}
          />
        ) : (
          <Compass key={id} id={id} session={session} />
        )
      }
    </WorkspaceFrame>
  );
}
function Compass({ id, session }: { id: string; session: Session }) {
  const client = useQueryClient();
  const key = ['compass', session.user!.id, id];
  const endpoint = '/api/workspaces/' + id + '/compass';
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api(endpoint, compassSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [reloading, setReloading] = useState(false);
  const editing = useEditor<CompassItem | null | 'mission'>();
  const editor = editing.value === 'mission' ? null : editing.value;
  const missionEditor =
    editing.value === 'mission' ||
    (editor?.kind === 'mission' && !editor.archived);
  const [showArchived, setShowArchived] = useState(false);
  const personal = id === session.user!.personalWorkspaceId;
  const label = personal ? text.mine : text.ours;
  const scope = { actor: session.user!.id, workspace: id };
  const [saved, setSaved] = useState(false);
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: missionKey(scope) }),
    ]);
  };
  const write = async (path: string, body: object) =>
    api(path, compassItem, { method: 'POST', csrf: session.csrfToken, body });
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const mission = query.data.items.find(
    (x) => x.kind === 'mission' && !x.archived,
  );
  const begin = (value: CompassItem | null | 'mission') => {
    setSaved(false);
    editing.open(value);
  };
  const toggle = async (item: CompassItem) => {
    await write(endpoint + '/' + item.id, {
      ...item,
      archived: !item.archived,
      expectedVersion: item.version,
    });
    setSaved(false);
    await refresh();
  };
  const form = (
    <SaveForm
      messages={{ MISSION_EXISTS: text.occupied }}
      label={missionEditor ? text.save : m.save}
      key={editor?.id + '-' + editor?.version}
      action={async (data) => {
        const input = {
          kind: String(data.get('kind')),
          title: String(data.get('title')),
          description: String(data.get('description')),
          desired: String(data.get('desired')),
          principles: String(data.get('principles')),
        };
        await write(
          endpoint + (editor ? '/' + editor.id : ''),
          editor
            ? {
                ...input,
                archived: editor.archived,
                expectedVersion: editor.version,
              }
            : input,
        );
        editing.finish();
        setSaved(input.kind === 'mission');
        await refresh();
      }}
      reload={async () => {
        setReloading(true);
        try {
          const fresh = await api(endpoint, compassSchema);
          const row = fresh.items.find((x) => x.id === editor?.id);
          client.setQueryData(key, fresh);
          if (row) editing.replace(row);
          else if (missionEditor) {
            const active = fresh.items.find(
              (x) => x.kind === 'mission' && !x.archived,
            );
            if (active) editing.replace(active);
          }
        } catch (error) {
          if (accessDenied(error))
            window.dispatchEvent(new Event(accessChanged));
          throw error;
        } finally {
          setReloading(false);
        }
      }}
      secondary={
        <Button type="button" onClick={() => editing.finish()}>
          {m.cancel}
        </Button>
      }
    >
      {editing.value === 'mission' ? (
        <input type="hidden" name="kind" value="mission" />
      ) : (
        <Select
          label={m.kind}
          name="kind"
          defaultValue={editor?.kind ?? (missionEditor ? 'mission' : 'area')}
        >
          {itemKind.options
            .filter(
              (kind) =>
                kind !== 'mission' || !mission || editor?.kind === 'mission',
            )
            .map((kind) => (
              <option key={kind} value={kind}>
                {m.kinds[kind]}
              </option>
            ))}
        </Select>
      )}
      <Field
        autoFocus
        label={m.title}
        name="title"
        required
        maxLength={80}
        defaultValue={editor?.title ?? ''}
      />
      <Textarea
        label={missionEditor ? label : m.description}
        name="description"
        maxLength={4000}
        defaultValue={editor?.description ?? ''}
      />
      <Textarea
        label={m.desired}
        name="desired"
        maxLength={2000}
        defaultValue={editor?.desired ?? ''}
      />
      <Textarea
        label={m.principles}
        name="principles"
        maxLength={2000}
        defaultValue={editor?.principles ?? ''}
      />
    </SaveForm>
  );
  return (
    <Revalidation
      pending={query.isFetching || reloading}
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : undefined
      }
    >
      <div className={exerciseCss.header}>
        <PageHeading>{m.compass}</PageHeading>
        <Link to="?exercises=1">
          <Icon name="compass" />
          {x.heading}
          <Icon name="arrow" />
        </Link>
      </div>
      <p className={styles.lead}>{m.intro}</p>
      <section className={css.panel} aria-label={label}>
        <h2 className={css.label}>
          <Icon name="compass" />
          {label}
        </h2>
        <p className={css.note}>{personal ? text.privacy : text.shared}</p>
        {missionEditor ? (
          form
        ) : mission ? (
          <>
            <h3 className={css.statement}>{mission.title}</h3>
            {mission.description && (
              <p className={css.body}>{mission.description}</p>
            )}
            {mission.desired && (
              <p className={css.body}>
                <strong>{m.desired}</strong> · {mission.desired}
              </p>
            )}
            {mission.principles && (
              <p className={css.body}>
                <strong>{m.principles}</strong> · {mission.principles}
              </p>
            )}
            {editor === undefined && (
              <div className={styles.actions}>
                <Button className={css.primary} onClick={() => begin(mission)}>
                  {text.edit}
                </Button>
                <div className={css.management}>
                  <SaveForm
                    label={m.archive}
                    action={() => toggle(mission)}
                    reload={refresh}
                  />
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <p className={css.statement}>
              {personal ? text.personalPrompt : text.groupPrompt}
            </p>
            {query.data.items.some(
              (x) => x.kind === 'mission' && x.archived,
            ) && <p>{text.choose}</p>}
            {editor === undefined && (
              <Button className={css.primary} onClick={() => begin('mission')}>
                {text.create}
              </Button>
            )}
          </>
        )}
        {saved && <p role="status">{text.saved}</p>}
        <MissionHistory {...scope} />
      </section>
      <h2>{text.other}</h2>
      <p>{personal ? m.privacy : text.shared}</p>
      {editor === undefined ? (
        <Button onClick={() => begin(null)}>{m.create}</Button>
      ) : (
        !missionEditor && <section className={styles.card}>{form}</section>
      )}
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
        {m.showArchived}
      </label>
      {!query.data.items.length && <p>{m.empty}</p>}
      <div className={styles.cards}>
        {query.data.items
          .filter((x) => x.id !== mission?.id && (showArchived || !x.archived))
          .map((item) => (
            <article
              key={item.id}
              aria-label={item.title}
              className={styles.card}
            >
              <p className={styles.context}>
                {m.kinds[item.kind]}
                {item.archived ? ' · ' + m.archived : ''}
              </p>
              <h2>{item.title}</h2>
              <p className={styles.text}>{item.description}</p>
              {item.desired && (
                <p className={styles.text}>
                  <strong>{m.desired}: </strong>
                  {item.desired}
                </p>
              )}
              {item.principles && (
                <p className={styles.text}>
                  <strong>{m.principles}: </strong>
                  {item.principles}
                </p>
              )}
              <SaveForm
                label={item.archived ? m.restore : m.archive}
                messages={{ MISSION_EXISTS: text.occupied }}
                action={() => toggle(item)}
                reload={refresh}
                secondary={
                  <Button
                    type="button"
                    disabled={editor !== undefined}
                    onClick={() => begin(item)}
                  >
                    {m.edit}
                  </Button>
                }
              />
            </article>
          ))}
      </div>
    </Revalidation>
  );
}
