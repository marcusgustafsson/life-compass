import { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import {
  householdView,
  type HouseholdChange,
  type HouseholdView,
} from '@kompass/contracts/responsibilities';
import { Button } from '@kompass/design-system';
import { api, ApiError } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import { WorkspaceFrame, ReadError } from '../planning/shared';
import { PageHeading } from '../page-help';
import { Icon } from '../ui/icon';
import { Areas, Editor } from './areas';
import { Balance } from './balance';
import { Reflection } from './reflection';
import { Guide, Summary } from './review';
import { Modal } from './shared';
import { HouseholdContext } from './household';
import { HouseholdPlanning, DirectionLinks } from './next';
import type { Area, Journal, Answer } from './model';
import { m, tabs, type Tab } from './copy';
import css from './style.module.css';

export function ResponsibilitiesPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) =>
        id.toLowerCase() === session.user!.personalWorkspaceId ? (
          <>
            <PageHeading>{m.title}</PageHeading>
            <p>{m.onlyGroup}</p>
            <Link to="/groups">{m.groups}</Link>
          </>
        ) : (
          <Household key={session.user!.id + id} id={id} session={session} />
        )
      }
    </WorkspaceFrame>
  );
}
type Dialog =
  | { type: 'editor'; area: Area | null; version: number }
  | { type: 'guide'; selection: Area[]; version: number }
  | { type: 'last' };
const icons = {
  areas: 'tasks',
  balance: 'wheel',
  journal: 'heart',
  plan: 'calendar',
  direction: 'compass',
} as const;
function answerWeeks(data: HouseholdView) {
  return [...new Set([...data.own.map((r) => r.week), ...data.weeks])].sort();
}
function journalFor(data: HouseholdView, actor: string): Journal {
  return Object.fromEntries(
    data.members.map((member) => [
      member.id,
      answerWeeks(data).map((week) => {
        if (member.id === actor)
          return (
            data.own.find((row) => row.week === week) ?? {
              values: {},
              shared: [],
            }
          );
        const values =
          data.received.find(
            (row) => row.author === member.id && row.week === week,
          )?.values ?? {};
        return { values, shared: Object.keys(values) as Answer['shared'] };
      }),
    ]),
  );
}
function Household({ id, session }: { id: string; session: Session }) {
  const actor = session.user!.id,
    client = useQueryClient();
  const queryKey = ['responsibilities', actor, id];
  const url = '/api/workspaces/' + id + '/responsibilities';
  const [params, go] = useSearchParams();
  const tab =
    (Object.keys(tabs) as Tab[]).find((k) => params.get('tab') === k) ??
    'areas';
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => api(url, householdView, undefined, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: tab === 'balance' || tab === 'plan' ? 30000 : false,
  });
  const [dialog, open] = useState<Dialog>();
  const [notice, notify] = useState('');
  const [error, fail] = useState('');
  const [pending, wait] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function close() {
    open(undefined);
    fail('');
  }
  function navigate(key: Tab) {
    notify('');
    fail('');
    void go({ tab: key });
  }
  async function save(change: HouseholdChange, message: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    fail('');
    notify('');
    try {
      await client.cancelQueries({ queryKey });
      const result = await api(
        url,
        householdView,
        { method: 'POST', csrf: session.csrfToken, body: change },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      client.setQueryData(queryKey, result);
      close();
      notify(message);
    } catch (e) {
      if (!controller.signal.aborted)
        fail(e instanceof ApiError && e.status === 409 ? m.stale : m.saveError);
    } finally {
      request.current = null;
      wait(false);
    }
  }
  const fallback = query.error ? (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  ) : (
    <Loading />
  );
  const data = query.data;
  if (!data) return fallback;
  const { board, members, week, past } = data;
  const weeks = answerWeeks(data);
  const { areas, draft, last, version } = board;
  const journal = journalFor(data, actor);
  function edit(area: Area | null) {
    fail('');
    open({ type: 'editor', area, version });
  }
  function review(selection: Area[]) {
    fail('');
    open({ type: 'guide', selection, version });
  }
  function record(index: number, answer: Answer) {
    const when = weeks[index]!;
    const prior = data?.own.find((row) => row.week === when);
    void save(
      {
        kind: 'answer',
        week: when,
        expectedVersion: prior?.version ?? 0,
        recipient: answer.recipient ?? null,
        values: answer.values,
        shared: answer.shared,
      },
      !Object.keys(answer.values).length
        ? m.deleted
        : prior?.shared.length && !answer.shared.length
          ? m.withdrawn
          : m.journalDone,
    );
  }
  function reload() {
    close();
    void query.refetch();
  }
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={fallback}
    >
      <PageHeading>{m.title}</PageHeading>
      <HouseholdContext.Provider
        value={{
          members,
          weeks,
          history: [...past.map((p) => p.week), week],
          live: true,
          error,
          pending,
          reload,
        }}
      >
        <div className={css.container + ' ' + css.live + ' ' + css.stack}>
          <nav className={css.nav} aria-label={m.title}>
            {(Object.keys(tabs) as Tab[]).map((k) => (
              <button
                key={k}
                disabled={pending}
                aria-current={tab === k ? 'page' : undefined}
                onClick={() => navigate(k)}
              >
                <Icon name={icons[k]} />
                {tabs[k]}
              </button>
            ))}
          </nav>
          {tab === 'areas' && <p>{m.sharedHint}</p>}
          {!dialog && error && (
            <div role="alert">
              {error}{' '}
              <button className={css.link} onClick={reload}>
                {m.reload}
              </button>
            </div>
          )}
          {(pending || notice) && (
            <p role="status">{pending ? m.pending : notice}</p>
          )}
          {(draft || last) && (
            <div className={css.actions}>
              {draft && <Button onClick={() => review([])}>{m.resume}</Button>}
              {last && (
                <button
                  className={css.link}
                  onClick={() => open({ type: 'last' })}
                >
                  {m.last}
                </button>
              )}
            </div>
          )}
          {tab === 'areas' && (
            <Areas areas={areas} edit={edit} review={review} />
          )}
          {tab === 'balance' && (
            <Balance
              key={version}
              areas={areas}
              past={past.map((row) => row.areas)}
              person={actor}
              journal={journal}
              edit={edit}
            />
          )}
          {tab === 'journal' && (
            <div inert={pending}>
              <Reflection
                key={
                  week +
                  members.map((x) => x.id).join() +
                  data.own.map((r) => r.week + '-' + r.version).join()
                }
                areas={areas}
                person={actor}
                journal={journal}
                save={record}
                plan={() => navigate('plan')}
              />
            </div>
          )}
          {tab === 'plan' && (
            <HouseholdPlanning
              id={id}
              data={data}
              session={session}
              review={review}
            />
          )}
          {tab === 'direction' && (
            <DirectionLinks
              id={id}
              personal={session.user!.personalWorkspaceId}
              data={data}
              review={review}
            />
          )}
          {dialog?.type === 'editor' && (
            <Editor
              areas={areas}
              current={dialog.area}
              close={close}
              save={(area) =>
                void save(
                  { kind: 'area', area, expectedVersion: dialog.version },
                  m.changed,
                )
              }
            />
          )}
          {dialog?.type === 'guide' && (
            <Guide
              areas={areas}
              selection={dialog.selection}
              draft={draft}
              close={() =>
                draft
                  ? void save(
                      { kind: 'discard', expectedVersion: dialog.version },
                      '',
                    )
                  : close()
              }
              pause={(value) =>
                void save(
                  {
                    kind: 'pause',
                    expectedVersion: dialog.version,
                    draft: value,
                  },
                  m.paused,
                )
              }
              confirm={(steps) =>
                void save(
                  { kind: 'confirm', expectedVersion: dialog.version, steps },
                  m.reviewed,
                )
              }
            />
          )}
          {dialog?.type === 'last' && last && (
            <Modal title={m.last} close={close}>
              <Summary steps={last} />
            </Modal>
          )}
        </div>
      </HouseholdContext.Provider>
    </Revalidation>
  );
}
