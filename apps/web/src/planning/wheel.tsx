import { PageHeading } from '../page-help';
import { WheelViews } from './wheel-views';
import { WheelStep } from './wheel-step';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import type { WorkspaceView } from '../workspace-navigation';
import css from './wheel.module.css';
import { AreaControls, WheelEditor } from './wheel-editor';
import { MissionSummary } from '../planning/mission';
import { Revalidation } from '../account/revalidation';
import { ShareComposer } from './sharing';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import {
  assessmentsSchema,
  type Assessment,
  compassSchema,
} from '@kompass/contracts/planning';
import { Button, Select } from '@kompass/design-system';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from './shared';
import { AssessmentChart } from './chart';
import { m, wheelMessages as w } from './messages';
export function WheelPage({
  session,
  view,
}: {
  session: Session;
  view: WorkspaceView;
}) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <WheelViews key={id} id={id} session={session} view={view}>
          <Wheel
            id={id}
            session={session}
            workspace={view.selected.data?.workspaces.find((w) => w.id === id)}
          />
        </WheelViews>
      )}
    </WorkspaceFrame>
  );
}
function Wheel({
  id,
  session,
  workspace,
}: {
  id: string;
  session: Session;
  workspace: WorkspaceSummary | undefined;
}) {
  const start = useRef<HTMLButtonElement>(null);
  const manage = useRef<HTMLAnchorElement>(null);
  const client = useQueryClient(),
    actor = session.user!.id;
  const endpoint = '/api/workspaces/' + id;
  const query = useQuery({
    queryKey: ['assessments', actor, id],
    queryFn: ({ signal }) =>
      api(endpoint + '/assessments', assessmentsSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const compass = useQuery({
    queryKey: ['compass', actor, id],
    queryFn: ({ signal }) =>
      api(endpoint + '/compass', compassSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [draft, setDraft] = useState<Assessment | null>(),
    [selected, setSelected] = useState<string>(),
    [comparison, setComparison] = useState('');
  const error = query.error ?? compass.error;
  const [params, setParams] = useSearchParams();
  const active =
    compass.data?.items.filter((i) => i.kind === 'area' && !i.archived) ?? [];
  const ready =
    !error && !query.isFetching && !compass.isFetching && active.length > 0;
  // Keep the request through first-time area setup, then consume it once.
  useEffect(() => {
    if (ready && params.get('new') === '1') {
      setDraft(null);
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  }, [ready, params, setParams]);
  if (error && (!query.data || !compass.data))
    return (
      <ReadError
        error={error}
        retry={() => {
          void query.refetch();
          void compass.refetch();
        }}
      />
    );
  if (!query.data || !compass.data) return <Loading />;
  const history = query.data.assessments;
  const personal = id === session.user!.personalWorkspaceId;
  const audience = personal ? w.privateAudience : w.groupAudience;
  const current = history.find((a) => a.id === selected) ?? history[0],
    previous = history.find((a) => a.id === comparison);
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const label = (a: Assessment) => {
    const matches = history.filter(
      (row) => row.title === a.title && row.assessedOn === a.assessedOn,
    );
    return (
      a.assessedOn +
      ' · ' +
      a.title +
      (matches.length > 1
        ? ' · ' + (matches.length - matches.indexOf(a)) + '/' + matches.length
        : '')
    );
  };
  return (
    <Revalidation
      pending={query.isFetching || compass.isFetching}
      error={error}
      fallback={
        error ? (
          <ReadError
            error={error}
            retry={() => {
              void query.refetch();
              void compass.refetch();
            }}
          />
        ) : undefined
      }
    >
      <header className={css.hero}>
        <div className={css.top}>
          <PageHeading
            firstStep={
              draft !== undefined ? undefined : active.length ? start : manage
            }
          >
            {m.wheel}
          </PageHeading>
          {draft === undefined && active.length > 0 && (
            <div className={styles.actions}>
              <Button
                ref={start}
                className={css.primary}
                onClick={() => setDraft(null)}
              >
                {w.new}
              </Button>
              {current && (
                <Button onClick={() => setDraft(current)}>{w.revise}</Button>
              )}
            </div>
          )}
        </div>
        {(!current || draft !== undefined) && (
          <p className={styles.lead}>{w.intro}</p>
        )}
        {draft === undefined && <p>{audience}</p>}
      </header>
      <MissionSummary actor={actor} workspace={id} personal={personal} />
      {draft === undefined ? (
        !active.length && <p>{w.needAreas}</p>
      ) : (
        <WheelEditor
          workspace={id}
          audience={audience}
          csrf={session.csrfToken}
          active={active}
          source={draft}
          refresh={async () => {
            await compass.refetch({ throwOnError: true });
          }}
          today={today}
          cancel={() => setDraft(undefined)}
          onSave={async (saved) => {
            setSelected(saved);
            setComparison(draft?.id ?? '');
            setDraft(undefined);
            await Promise.all([
              client.invalidateQueries({
                queryKey: ['assessments', actor, id],
              }),
              client.invalidateQueries({
                queryKey: ['latest-wheel', actor, id],
              }),
            ]);
          }}
        />
      )}
      {draft === undefined &&
        (!history.length ? (
          <p>{w.empty}</p>
        ) : (
          current && (
            <>
              <div className={css.fields}>
                <Select
                  label={w.show}
                  value={current.id}
                  onChange={(e) => {
                    setSelected(e.target.value);
                    if (comparison === e.target.value) setComparison('');
                  }}
                >
                  {history.map((a) => (
                    <option key={a.id} value={a.id}>
                      {label(a)}
                    </option>
                  ))}
                </Select>
                <Select
                  label={w.compare}
                  value={comparison}
                  onChange={(e) => setComparison(e.target.value)}
                >
                  <option value="">{w.none}</option>
                  {history
                    .filter((a) => a.id !== current.id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {label(a)}
                      </option>
                    ))}
                </Select>
              </div>
              <p className={css.recorded}>
                {w.recorded}:{' '}
                {new Intl.DateTimeFormat('sv-SE', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(current.recordedAt))}
              </p>
              <AssessmentChart
                current={current}
                previous={previous}
                renderStep={(step, areaId) =>
                  workspace &&
                  current.workspaceId === workspace.id && (
                    <WheelStep
                      key={current.id + areaId}
                      step={step}
                      workspace={workspace}
                      session={session}
                    />
                  )
                }
              />
              {personal && (
                <ShareComposer
                  key={current.id}
                  assessment={current}
                  session={session}
                />
              )}
            </>
          )
        ))}
      {draft === undefined && (
        <AreaControls
          manage={manage}
          workspace={id}
          csrf={session.csrfToken}
          items={compass.data.items}
          refresh={() =>
            client.invalidateQueries({ queryKey: ['compass', actor, id] })
          }
        />
      )}
    </Revalidation>
  );
}
