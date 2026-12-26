import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  checkInResult,
  journal,
  moods,
  type Entry,
  type CheckInCommand,
} from '@kompass/contracts/check-ins';
import { WorkspaceFrame } from '../planning/shared';
import { Revalidation } from '../account/revalidation';
import { PageHeading } from '../page-help';
import { api, ApiError } from '../account/api';
import { Perspective } from './perspective';
import { Latest } from './latest';
import { Editor, keyFor, labelFor } from './editor';
import { t } from './messages';
import css from './style.module.css';

function Trend({ entries }: { entries: Entry[] }) {
  return (
    <details className={css.trend}>
      <summary>{t.trend}</summary>
      <p>{t.trendHint}</p>
      <table aria-label={t.trend}>
        <thead>
          <tr>
            <th scope="col">{t.day}</th>
            <th scope="col">{t.mood}</th>
            <th scope="col">{t.energy}</th>
          </tr>
        </thead>
        <tbody>
          {entries
            .slice(0, 30)
            .reverse()
            .map((e) => (
              <tr key={e.id}>
                <th scope="row">{e.day}</th>
                <td>
                  <span className={css.track} aria-hidden="true">
                    <i style={{ left: moods.indexOf(e.mood) * 25 + '%' }} />
                  </span>
                  {t.moods[e.mood]}
                </td>
                <td>{e.energy ?? '–'}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </details>
  );
}
type Action = { mode: 'edit' | 'share' | 'delete'; entry: Entry };
function Personal({ session }: { session: Session }) {
  const actor = session.user!.id;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const create = params.get('new') === '1';
  const [action, choose] = useState<Action | null>(null);
  const [notice, notify] = useState('');
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const submitting = useRef(false);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['check-ins', actor],
    queryFn: async ({ signal }) => {
      const data = await api('/api/check-ins', journal, undefined, signal);
      if (data.actorId !== actor) throw new Error('SESSION_CHANGED');
      return data;
    },
    gcTime: 0,
    networkMode: 'always',
    retry: false,
    refetchOnWindowFocus: 'always',
  });
  function close() {
    if (create) void navigate({ search: '' }, { replace: true });
    choose(null);
    fail('');
  }
  async function save(input: CheckInCommand) {
    if (submitting.current || error) return;
    submitting.current = true;
    wait(true);
    notify('');
    try {
      await api('/api/check-ins', checkInResult, {
        method: 'POST',
        csrf: session.csrfToken,
        body: input,
      });
      await client.invalidateQueries({ queryKey: ['check-in-latest', actor] });
      await query.refetch();
      close();
      notify(
        input.action === 'delete'
          ? t.removed
          : input.action === 'revoke'
            ? t.revoked
            : t.done,
      );
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError'))
        fail(e instanceof ApiError && e.status === 409 ? t.conflict : t.failed);
    } finally {
      submitting.current = false;
      wait(false);
    }
  }
  const history = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (notice && !create && !action) history.current?.focus();
  }, [notice, create, action]);
  const data = query.data;
  return (
    <>
      <PageHeading>{t.title}</PageHeading>
      <Revalidation
        pending={query.isFetching}
        error={query.error}
        fallback={
          query.error ? (
            <div role="alert">
              {t.loadError}{' '}
              <Button onClick={() => void query.refetch()}>{t.retry}</Button>
            </div>
          ) : undefined
        }
      >
        {data && (
          <>
            {error && (
              <div role="alert">
                {error}{' '}
                <Button
                  onClick={() => {
                    close();
                    void query.refetch();
                  }}
                >
                  {t.refresh}
                </Button>
              </div>
            )}
            {create || (action && action.mode !== 'delete') ? (
              <Editor
                today={data.today}
                recipients={data.recipients}
                {...(!create && action
                  ? { entry: action.entry, shareOnly: action.mode === 'share' }
                  : {})}
                busy={busy || !!error}
                cancel={close}
                save={(input) => void save(input)}
              />
            ) : (
              <>
                <div className={css.bar}>
                  <p>{t.privacy}</p>
                  <Link
                    className={css.cta}
                    to="?new=1"
                    onClick={() => {
                      choose(null);
                      notify('');
                    }}
                  >
                    {t.start}
                  </Link>
                </div>
                {notice && <p role="status">{notice}</p>}
                <section className={css.stack} aria-label={t.history}>
                  <h2 ref={history} tabIndex={-1}>
                    {t.history}
                  </h2>
                  {data.entries.length ? (
                    <Trend entries={data.entries} />
                  ) : (
                    <p>{t.empty}</p>
                  )}
                  {data.entries.map((entry) => {
                    const person =
                      entry.share &&
                      data.recipients.find(
                        (p) => keyFor(p) === keyFor(entry.share!),
                      );
                    const removing =
                      action?.mode === 'delete' && action.entry.id === entry.id;
                    return (
                      <article className={css.card} key={entry.id}>
                        <div className={css.bar}>
                          <Perspective value={entry} />
                          <span className={css.badge}>
                            {person
                              ? t.sent + labelFor(person, data.recipients)
                              : entry.share
                                ? t.hidden
                                : t.onlyMe}
                          </span>
                        </div>
                        {entry.note && (
                          <details>
                            <summary>{t.note}</summary>
                            <p className={css.note}>{entry.note}</p>
                          </details>
                        )}
                        <fieldset
                          className={css.actions}
                          disabled={busy || !!error}
                          aria-label={entry.day}
                        >
                          {removing ? (
                            <>
                              <p>{t.deleteHint}</p>
                              <Button
                                onClick={() =>
                                  void save({
                                    id: entry.id,
                                    action: 'delete',
                                    expectedVersion: entry.version,
                                  })
                                }
                              >
                                {t.delete}
                              </Button>
                              <Button onClick={close}>{t.cancel}</Button>
                            </>
                          ) : (
                            <>
                              <Button
                                onClick={() => choose({ mode: 'edit', entry })}
                              >
                                {t.edit}
                              </Button>
                              {entry.share ? (
                                <Button
                                  onClick={() =>
                                    void save({
                                      id: entry.id,
                                      action: 'revoke',
                                      expectedVersion: entry.version,
                                    })
                                  }
                                >
                                  {t.revoke}
                                </Button>
                              ) : (
                                !!data.recipients.length && (
                                  <Button
                                    onClick={() =>
                                      choose({ mode: 'share', entry })
                                    }
                                  >
                                    {t.share}
                                  </Button>
                                )
                              )}
                              <Button
                                className={css.quiet}
                                onClick={() =>
                                  choose({ mode: 'delete', entry })
                                }
                              >
                                {t.remove}
                              </Button>
                            </>
                          )}
                        </fieldset>
                      </article>
                    );
                  })}
                </section>
              </>
            )}
          </>
        )}
      </Revalidation>
    </>
  );
}
export function CheckInsPage({ session }: { session: Session }) {
  const personal = session.user!.personalWorkspaceId;
  return (
    <WorkspaceFrame session={session}>
      {(id) =>
        id.toLowerCase() === personal ? (
          <Personal session={session} />
        ) : (
          <>
            <PageHeading>{t.title}</PageHeading>
            <Latest
              actor={session.user!.id}
              workspace={id}
              personal={personal}
            />
            <Link to={'/workspaces/' + personal + '/check-ins'}>
              {t.mySpace}
            </Link>
          </>
        )
      }
    </WorkspaceFrame>
  );
}
