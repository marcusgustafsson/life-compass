import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  agreementHistory,
  agreementPreview,
  agreementRecord,
  type AgreementSnapshot,
} from '@kompass/contracts/weekly-agreements';
import { api, ApiError } from '../account/api';
import { Loading } from '../account/shared';
import { ReadError, styles } from '../planning/shared';
import { addDays, dateLabel } from '../calendar/dates';
import { f } from '../food/messages';
import { sm } from '../food/shopping-messages';
import { mm } from '../food/meal-messages';
import { em } from '../everyday/messages';
import { gm } from './guide-messages';
import { wm } from './messages';
import css from './guide.module.css';

type Scope = { workspace: string; week: string; session: Session };
const endpoint = (workspace: string, week: string) =>
  '/api/workspaces/' + workspace + '/weekly/' + week + '/guide';
const key = (scope: Scope) => [
  'week-agreements',
  scope.session.user!.id,
  scope.workspace,
  scope.week,
];
const stamp = (time: string) => new Date(time).toLocaleString('sv-SE');
const status = { open: gm.open, purchased: sm.bought, home: sm.home };

type Appointment = AgreementSnapshot['events'][number];
function byStart(a: Appointment, b: Appointment) {
  const date = a.start.slice(0, 10).localeCompare(b.start.slice(0, 10));
  if (date) return date;
  if (a.start.length === 10 || b.start.length === 10)
    return a.start.length - b.start.length;
  return (
    Date.parse(a.start) - Date.parse(b.start) || a.start.localeCompare(b.start)
  );
}
function when({ start, end }: Appointment) {
  const day = dateLabel(start.slice(0, 10)),
    last = dateLabel(end.slice(0, 10));
  if (start.length === 10) return start === end ? day : day + ' – ' + last;
  const transition = start.slice(16) !== end.slice(16);
  const clock = (value: string) =>
    value.slice(11, 16) + (transition ? ' UTC' + value.slice(16) : '');
  return (
    day +
    ' · ' +
    clock(start) +
    (day === last ? '–' : ' – ' + last + ' · ') +
    clock(end)
  );
}
export function AgreedPlan({ plan }: { plan: AgreementSnapshot }) {
  const trip = plan.trip;
  const unplanned = plan.dinners.flatMap((meal, i) =>
    meal ? [] : [dateLabel(addDays(plan.week, i))],
  );
  const notes = [
    ...(Object.keys(gm.notes) as (keyof typeof gm.notes)[]).map((k) => [
      gm.notes[k],
      plan.notes[k],
    ]),
    [wm.focus, plan.focus],
    [wm.recovery, plan.recovery],
  ];
  return (
    <div className={css.agreement}>
      <section>
        <h3>{wm.week(plan.week, addDays(plan.week, 6))}</h3>
        {notes.map(
          ([label, value]) =>
            value && (
              <p key={label}>
                <strong>{label}</strong>
                <br />
                {value}
              </p>
            ),
        )}
        <h3>{wm.priorities}</h3>
        {plan.priorities.length ? (
          <ul>
            {plan.priorities.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        ) : (
          <p>{wm.noPriorities}</p>
        )}
      </section>
      <section>
        <h3>{wm.schedule}</h3>
        {plan.events.length ? (
          <>
            <p>{plan.timeZone}</p>
            <ul>
              {[...plan.events].sort(byStart).map((e, i) => (
                <li key={i}>
                  <strong>{e.title}</strong>
                  <br />
                  {when(e)}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>{gm.none}</p>
        )}
      </section>
      <section>
        <h3>{gm.labels.responsibilities}</h3>
        {plan.tasks.length ? (
          <ul>
            {[...plan.tasks]
              .sort((a, b) =>
                (a.plannedDate ?? '').localeCompare(b.plannedDate ?? ''),
              )
              .map((t, i) => (
                <li key={i}>
                  <strong>{t.title}</strong>
                  <br />
                  {[
                    t.assigneeName ?? gm.unassigned,
                    t.plannedDate && dateLabel(t.plannedDate),
                    em.statuses[t.status],
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </li>
              ))}
          </ul>
        ) : (
          <p>{gm.empty}</p>
        )}
      </section>
      <section>
        <h3>{mm.title}</h3>
        {plan.dinners.map(
          (d, i) =>
            d && (
              <p key={i}>
                <strong>{dateLabel(addDays(plan.week, i))}</strong>
                <br />
                {[
                  d.kind === 'text' || d.kind === 'recipe' ? '' : mm[d.kind],
                  d.title,
                  f.portions(d.servings),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ),
        )}
        {unplanned.length > 0 && (
          <p className={styles.meta}>
            <strong>{gm.free}</strong>
            <br />
            {unplanned.join(', ')}
          </p>
        )}
        <h3>{sm.trip}</h3>
        <p>
          {trip
            ? [
                trip.title,
                trip.assigneeName ?? gm.unassigned,
                trip.plannedDate ?? sm.unscheduled,
                trip.archived ? sm.archived : em.statuses[trip.status],
              ].join(' · ')
            : gm.none}
        </p>
        {plan.groceries.length ? (
          <ul>
            {plan.groceries.map((g, i) => (
              <li key={i}>
                {g.name}
                {g.unit && ' ' + g.amount + ' ' + f.units[g.unit]} ·{' '}
                {status[g.status]}
              </li>
            ))}
          </ul>
        ) : (
          <p>{sm.empty}</p>
        )}
      </section>
    </div>
  );
}

export function Agreements({
  previous = false,
  ...scope
}: Scope & { previous?: boolean }) {
  const history = useQuery({
    queryKey: key(scope),
    queryFn: ({ signal }) =>
      api(
        endpoint(scope.workspace, scope.week) + '/history',
        agreementHistory,
        undefined,
        signal,
      ),
    retry: false,
    gcTime: 0,
    refetchOnReconnect: 'always',
    networkMode: 'always',
  });
  if (history.error)
    return (
      <ReadError error={history.error} retry={() => void history.refetch()} />
    );
  if (history.isFetching || !history.data?.length) return null;
  const [latest, ...older] = history.data;
  const title = previous ? gm.last : gm.history;
  return (
    <section aria-label={title} className={css.archive}>
      {!previous && (
        <p>
          <strong>{gm.confirmed}</strong> · {stamp(latest!.recordedAt)}
        </p>
      )}
      <details>
        <summary>{title}</summary>
        <p>{stamp(latest!.recordedAt)}</p>
        <AgreedPlan plan={latest!.snapshot} />
        {!previous &&
          older.map((record, i) => (
            <details key={i}>
              <summary>{stamp(record.recordedAt)}</summary>
              <AgreedPlan plan={record.snapshot} />
            </details>
          ))}
      </details>
    </section>
  );
}

export function Preview({
  version,
  wait,
  pending,
  finish,
  ...scope
}: Scope & {
  version: number;
  wait: (v: boolean) => void;
  pending: boolean;
  finish: () => void;
}) {
  const client = useQueryClient();
  const root = endpoint(scope.workspace, scope.week);
  const [confirmed, done] = useState(false),
    [error, fail] = useState('');
  const preview = useQuery({
    queryKey: [...key(scope), 'preview', version],
    queryFn: ({ signal }) =>
      api(root + '/preview', agreementPreview, undefined, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    networkMode: 'always',
  });
  const value = preview.data;
  if (preview.isFetching) return <Loading />;
  const stale =
    preview.error instanceof ApiError && preview.error.status === 409;
  if (!value || preview.error)
    return (
      <div role="alert">
        {stale ? gm.changed : gm.failed}{' '}
        <Button onClick={() => void preview.refetch()}>{gm.review}</Button>
      </div>
    );
  async function confirm() {
    if (!value || pending) return;
    wait(true);
    fail('');
    try {
      await api(root + '/confirm', agreementRecord, {
        method: 'POST',
        csrf: scope.session.csrfToken,
        body: { token: value.token, expectedVersion: value.version },
      });
      done(true);
      await client.invalidateQueries({ queryKey: key(scope), exact: true });
    } catch (e) {
      fail(
        e instanceof ApiError && e.status === 409 ? gm.changed : gm.saveError,
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>{gm.preview}</p>
      <AgreedPlan plan={value.snapshot} />
      {error && <p role="alert">{error}</p>}
      {confirmed ? (
        <div className={styles.actions}>
          <strong role="status">{gm.confirmed}</strong>
          <Button onClick={finish}>{gm.finish}</Button>
        </div>
      ) : (
        <div className={styles.actions}>
          <Button
            disabled={pending || error === gm.changed}
            onClick={() => void confirm()}
          >
            {gm.confirm}
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              fail('');
              void preview.refetch();
            }}
          >
            {gm.review}
          </Button>
        </div>
      )}
    </>
  );
}
