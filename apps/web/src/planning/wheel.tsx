import { MissionSummary } from '../planning/mission';
import { Revalidation } from '../account/revalidation';
import { ShareComposer } from './sharing';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import {
  assessmentsSchema,
  assessmentSchema,
  compassSchema,
} from '@kompass/contracts/planning';
import { Button, Field, Textarea, Select } from '@kompass/design-system';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { WorkspaceFrame, SaveForm, ReadError, styles } from './shared';
import { AssessmentChart } from './chart';
import { m, wheelMessages as w } from './messages';
export function WheelPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <Wheel key={id} id={id} session={session} />}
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
  const [creating, setCreating] = useState(false),
    [selected, setSelected] = useState<string>(),
    [comparison, setComparison] = useState(''),
    [areas, setAreas] = useState<string[]>([]);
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
  const label = (a: { title: string; assessedOn: string; id: string }) =>
    a.assessedOn + ' · ' + a.title + ' · ' + a.id.slice(0, 8);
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
      <h1>{m.wheel}</h1>
      <MissionSummary
        actor={session.user!.id}
        workspace={id}
        personal={id === session.user!.personalWorkspaceId}
      />
      <p className={styles.lead}>{w.intro}</p>
      <p>
        {id === session.user!.personalWorkspaceId
          ? w.privateAudience
          : w.groupAudience}
      </p>
      <p>{w.immutable}</p>
      {!active.length ? (
        <p>{w.needAreas}</p>
      ) : !creating ? (
        <Button
          onClick={() => {
            setAreas([]);
            setCreating(true);
          }}
        >
          {w.new}
        </Button>
      ) : (
        <section className={styles.card}>
          <SaveForm
            label={w.save}
            action={async (data) => {
              const entries = areas.map((areaId) => ({
                areaId,
                satisfaction: Number(data.get(areaId + '-satisfaction')),
                importance: Number(data.get(areaId + '-importance')),
                desired: String(data.get(areaId + '-desired')),
                priority: String(data.get(areaId + '-priority')),
                reflection: String(data.get(areaId + '-reflection')),
                improvement: String(data.get(areaId + '-improvement')),
              }));
              const saved = await api(
                endpoint + '/assessments',
                assessmentSchema,
                {
                  method: 'POST',
                  csrf: session.csrfToken,
                  body: {
                    title: String(data.get('title')),
                    assessedOn: String(data.get('date')),
                    entries,
                  },
                },
              );
              setSelected(saved.id);
              setCreating(false);
              await client.invalidateQueries({
                queryKey: ['assessments', actor, id],
              });
            }}
            secondary={
              <Button type="button" onClick={() => setCreating(false)}>
                {m.cancel}
              </Button>
            }
          >
            <Field label={w.title} name="title" maxLength={80} required />
            <Field
              label={w.date}
              name="date"
              type="date"
              required
              defaultValue={today}
            />
            <fieldset className={styles.fieldset}>
              <legend>{w.choose}</legend>
              {active.map((a) => (
                <label key={a.id} className={styles.check}>
                  <input
                    type="checkbox"
                    checked={areas.includes(a.id)}
                    disabled={!areas.includes(a.id) && areas.length >= 30}
                    onChange={(e) =>
                      setAreas(
                        e.target.checked
                          ? [...areas, a.id]
                          : areas.filter((id) => id !== a.id),
                      )
                    }
                  />
                  {a.title}
                </label>
              ))}
            </fieldset>
            {active
              .filter((a) => areas.includes(a.id))
              .map((a) => (
                <fieldset className={styles.fieldset} key={a.id}>
                  <legend>{a.title}</legend>
                  <Field
                    label={w.satisfaction}
                    name={a.id + '-satisfaction'}
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    required
                  />
                  <Field
                    label={w.importance}
                    name={a.id + '-importance'}
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    required
                  />
                  {(
                    [
                      'desired',
                      'priority',
                      'reflection',
                      'improvement',
                    ] as const
                  ).map((field) => (
                    <Textarea
                      key={field}
                      label={w[field]}
                      name={a.id + '-' + field}
                      maxLength={2000}
                    />
                  ))}
                </fieldset>
              ))}
          </SaveForm>
        </section>
      )}
      {!history.length ? (
        <p>{w.empty}</p>
      ) : (
        current && (
          <>
            <Select
              label={w.show}
              value={current.id}
              onChange={(e) => setSelected(e.target.value)}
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
              {history.map((a) => (
                <option key={a.id} value={a.id}>
                  {label(a)}
                </option>
              ))}
            </Select>
            <p>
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
      )}
    </Revalidation>
  );
}
