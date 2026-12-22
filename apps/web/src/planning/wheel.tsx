import { WheelViews } from './wheel-views';
import type { WorkspaceView } from '../workspace-navigation';
import css from './wheel.module.css';
import { AreaControls, WheelEditor } from './wheel-editor';
import { MissionSummary } from '../planning/mission';
import { Revalidation } from '../account/revalidation';
import { ShareComposer } from './sharing';
import { useState } from 'react';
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
          <Wheel id={id} session={session} />
        </WheelViews>
      )}
    </WorkspaceFrame>
  );
}
function Wheel({ id, session }: { id: string; session: Session }) {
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
  const active = compass.data.items.filter(
      (i) => i.kind === 'area' && !i.archived,
    ),
    history = query.data.assessments;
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
          <h1>{m.wheel}</h1>
          {draft === undefined && active.length > 0 && (
            <div className={styles.actions}>
              <Button className={css.primary} onClick={() => setDraft(null)}>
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
        <p>
          {id === session.user!.personalWorkspaceId
            ? w.privateAudience
            : w.groupAudience}
        </p>
      </header>
      <MissionSummary
        actor={session.user!.id}
        workspace={id}
        personal={id === session.user!.personalWorkspaceId}
      />
      {draft === undefined ? (
        !active.length && <p>{w.needAreas}</p>
      ) : (
        <WheelEditor
          workspace={id}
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
              <AssessmentChart current={current} previous={previous} />
              {id === session.user!.personalWorkspaceId && (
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
