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
import { WorkspaceFrame, ReadError, SaveForm, styles } from './shared';
import { m } from './messages';
export function CompassPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <Compass key={id} id={id} session={session} />}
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
  const [editor, setEditor] = useState<CompassItem | null>(),
    [showArchived, setShowArchived] = useState(false);
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: key });
  };
  const write = async (path: string, body: object) =>
    api(path, compassItem, { method: 'POST', csrf: session.csrfToken, body });
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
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
      <h1>{m.compass}</h1>
      <p className={styles.lead}>{m.intro}</p>
      <p>{m.privacy}</p>
      {editor === undefined ? (
        <Button onClick={() => setEditor(null)}>{m.create}</Button>
      ) : (
        <section className={styles.card}>
          <SaveForm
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
              setEditor(undefined);
              await refresh();
            }}
            reload={async () => {
              setReloading(true);
              try {
                const fresh = await api(endpoint, compassSchema);
                const row = fresh.items.find((x) => x.id === editor?.id);
                if (row) setEditor(row);
              } catch (error) {
                if (accessDenied(error))
                  window.dispatchEvent(new Event(accessChanged));
                throw error;
              } finally {
                setReloading(false);
              }
            }}
            secondary={
              <Button type="button" onClick={() => setEditor(undefined)}>
                {m.cancel}
              </Button>
            }
          >
            <Select
              label={m.kind}
              name="kind"
              defaultValue={editor?.kind ?? 'area'}
            >
              {itemKind.options.map((kind) => (
                <option key={kind} value={kind}>
                  {m.kinds[kind]}
                </option>
              ))}
            </Select>
            <Field
              label={m.title}
              name="title"
              required
              maxLength={80}
              defaultValue={editor?.title ?? ''}
            />
            <Textarea
              label={m.description}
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
        </section>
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
          .filter((x) => showArchived || !x.archived)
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
                action={async () => {
                  await write(endpoint + '/' + item.id, {
                    ...item,
                    archived: !item.archived,
                    expectedVersion: item.version,
                  });
                  await refresh();
                }}
                secondary={
                  <Button type="button" onClick={() => setEditor(item)}>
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
