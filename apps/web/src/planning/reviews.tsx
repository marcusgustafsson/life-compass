import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Select, Textarea } from '@kompass/design-system';
import {
  reviewsRead,
  reviewSchema,
  contributionSchema,
  periodType,
  type AnnualPlan,
  type AnnualReview,
  type Contribution,
  type PeriodType,
} from '@kompass/contracts/annual';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { ReadError, SaveForm, styles } from './shared';
import { a, mi, rv } from './annual-messages';
const label = (r: AnnualReview) =>
  rv.label(rv.types[r.periodType], r.periodIndex, r.revision);
export function Reviews({
  plan,
  session,
  latestPlan,
}: {
  plan: AnnualPlan;
  session: Session;
  latestPlan: () => Promise<AnnualPlan>;
}) {
  const endpoint =
    '/api/workspaces/' + plan.workspaceId + '/plans/' + plan.year;
  const query = useQuery({
    queryKey: ['annual-reviews', session.user!.id, plan.workspaceId, plan.year],
    queryFn: ({ signal }) =>
      api(endpoint + '/reviews', reviewsRead, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [type, setType] = useState<PeriodType>('monthly'),
    [index, setIndex] = useState(1),
    [contribution, setContribution] = useState<Contribution | null>(),
    [capture, setCapture] = useState<number>(),
    [selected, setSelected] = useState(''),
    [compare, setCompare] = useState('');
  const refresh = async () => {
    const result = await query.refetch();
    if (result.error) {
      if (accessDenied(result.error))
        window.dispatchEvent(new Event(accessChanged));
      throw result.error;
    }
    return result.data!;
  };
  const post = (body: object) => ({
    method: 'POST' as const,
    csrf: session.csrfToken,
    body,
  });
  const clear = () => {
    setContribution(undefined);
    setCapture(undefined);
  };
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const { reviews, contributions } = query.data,
    voices = contributions.filter(
      (c) => c.periodType === type && c.periodIndex === index,
    ),
    own = voices.find((c) => c.authorId === session.user!.id),
    current = reviews.find((r) => r.id === selected) ?? reviews[0],
    comparison = reviews.find((r) => r.id === compare);
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : undefined
      }
    >
      <section aria-label={rv.title} className={styles.page}>
        <h2>{rv.title}</h2>
        <p>{rv.intro}</p>
        <div className={styles.cards}>
          <Select
            label={rv.periodType}
            value={type}
            onChange={(e) => {
              setType(e.target.value as PeriodType);
              setIndex(1);
              clear();
            }}
          >
            {periodType.options.map((t) => (
              <option key={t} value={t}>
                {rv.types[t]}
              </option>
            ))}
          </Select>
          <Select
            label={rv.period}
            value={index}
            onChange={(e) => {
              setIndex(Number(e.target.value));
              clear();
            }}
          >
            {Array.from(
              {
                length: type === 'monthly' ? 12 : type === 'quarterly' ? 4 : 1,
              },
              (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {type === 'monthly'
                    ? mi.months[i]
                    : type === 'quarterly'
                      ? a.quarter(i + 1)
                      : plan.year}
                </option>
              ),
            )}
          </Select>
        </div>
        <section className={styles.card}>
          <h3>{rv.voices}</h3>
          {!voices.length && <p>{rv.noVoices}</p>}
          {voices.map((c) => (
            <p key={c.id} className={styles.text}>
              <strong>{c.authorName}: </strong>
              {c.body}
            </p>
          ))}
          {contribution === undefined ? (
            <Button onClick={() => setContribution(own ?? null)}>
              {rv.write}
            </Button>
          ) : (
            <SaveForm
              key={type + index + (contribution?.version ?? 0)}
              label={rv.saveContribution}
              reload={async () => {
                const fresh = await refresh();
                setContribution(
                  fresh.contributions.find(
                    (c) =>
                      c.authorId === session.user!.id &&
                      c.periodType === type &&
                      c.periodIndex === index,
                  ) ?? null,
                );
              }}
              secondary={
                <Button
                  type="button"
                  onClick={() => setContribution(undefined)}
                >
                  {a.cancel}
                </Button>
              }
              action={async (d) => {
                await api(
                  endpoint + '/contributions',
                  contributionSchema,
                  post({
                    periodType: type,
                    periodIndex: index,
                    body: String(d.get('body')),
                    expectedVersion: contribution?.version ?? 0,
                  }),
                );
                setContribution(undefined);
                await refresh();
                await latestPlan();
              }}
            >
              <Textarea
                label={rv.contribution}
                name="body"
                maxLength={4000}
                defaultValue={contribution?.body ?? ''}
              />
            </SaveForm>
          )}
        </section>
        {capture === undefined ? (
          <Button onClick={() => setCapture(plan.version)}>{rv.new}</Button>
        ) : (
          <section className={styles.card}>
            <p>{rv.immutable}</p>
            <SaveForm
              key={type + index + '-' + capture}
              label={rv.save}
              reload={async () => {
                await refresh();
                setCapture((await latestPlan()).version);
              }}
              secondary={
                <Button type="button" onClick={() => setCapture(undefined)}>
                  {a.cancel}
                </Button>
              }
              action={async (d) => {
                const row = await api(
                  endpoint + '/reviews',
                  reviewSchema,
                  post({
                    periodType: type,
                    periodIndex: index,
                    expectedPlanVersion: capture,
                    conclusion: String(d.get('conclusion')),
                    nextSteps: String(d.get('nextSteps')),
                  }),
                );
                setCapture(undefined);
                setSelected(row.id);
                await refresh();
                await latestPlan();
              }}
            >
              <Textarea
                label={rv.conclusion}
                name="conclusion"
                maxLength={4000}
              />
              <Textarea
                label={rv.nextSteps}
                name="nextSteps"
                maxLength={4000}
              />
            </SaveForm>
          </section>
        )}
        {!reviews.length ? (
          <p>{rv.empty}</p>
        ) : (
          <>
            <div className={styles.cards}>
              <Select
                label={rv.select}
                value={current?.id ?? ''}
                onChange={(e) => setSelected(e.target.value)}
              >
                {reviews.map((r) => (
                  <option key={r.id} value={r.id}>
                    {label(r)}
                  </option>
                ))}
              </Select>
              <Select
                label={rv.compare}
                value={compare}
                onChange={(e) => setCompare(e.target.value)}
              >
                <option value="">{rv.none}</option>
                {reviews.map((r) => (
                  <option key={r.id} value={r.id}>
                    {label(r)}
                  </option>
                ))}
              </Select>
            </div>
            <div className={styles.cards}>
              {current && <Snapshot review={current} name={rv.history} />}{' '}
              {comparison && (
                <Snapshot review={comparison} name={rv.comparison} />
              )}
            </div>
          </>
        )}
      </section>
    </Revalidation>
  );
}
function Snapshot({ review: r, name }: { review: AnnualReview; name: string }) {
  const s = r.snapshot;
  return (
    <section aria-label={name} className={styles.card}>
      <h3>{name}</h3>
      <p>{label(r)}</p>
      <p>
        {rv.periodDates}: {r.periodStart} – {r.periodEnd}
      </p>
      <p>
        {rv.recorded}:{' '}
        {new Date(r.recordedAt).toLocaleString('sv-SE', {
          timeZone: s.plan.timeZone,
        })}{' '}
        · {s.plan.timeZone}
      </p>
      <p>
        {rv.author}: {r.authorName}
      </p>
      <p>
        {rv.asOf}: {s.asOf}
      </p>
      <h4>{rv.conclusion}</h4>
      <p className={styles.text}>{s.conclusion}</p>
      <h4>{rv.nextSteps}</h4>
      <p className={styles.text}>{s.nextSteps}</p>
      <h4>{rv.state}</h4>
      {(['theme', 'vision', 'priorities', 'more', 'less'] as const).map((k) => (
        <p key={k} className={styles.text}>
          <strong>{a[k]}: </strong>
          {s.plan[k]}
        </p>
      ))}
      {s.plan.quarters.map((q) => (
        <p className={styles.text} key={q.quarter}>
          <strong>{a.quarter(q.quarter)}: </strong>
          {q.theme}
          <br />
          {q.priorities}
        </p>
      ))}
      <h4>{a.goals}</h4>
      {s.goals.map((g) => (
        <div key={g.id} className={styles.row}>
          <p>
            <strong>{g.title}</strong> · {a.statuses[g.status]}
            {g.archived ? ' · ' + a.archived : ''}
          </p>
          <p className={styles.text}>{g.description}</p>
          <p className={styles.text}>{g.motivation}</p>
          <p className={styles.text}>{g.progressNote}</p>
          {g.type === 'numeric' ? (
            <p>
              {g.current} / {g.target} {g.unit} · {g.progress.percent} %
            </p>
          ) : g.type === 'milestone' ? (
            <p>
              {a.milestoneMetric}{' '}
              {mi.progress(
                g.progress.completed ?? 0,
                g.progress.eligible ?? 0,
                g.progress.paused ?? 0,
                g.progress.percent,
              )}
            </p>
          ) : (
            <p>{a.noMetric}</p>
          )}
        </div>
      ))}
      <h4>{mi.title}</h4>
      {s.milestones.map((m) => (
        <div key={m.id} className={styles.row}>
          <p>
            <strong>{m.title}</strong> · {m.targetDate} · {a.statuses[m.status]}
            {m.archived ? ' · ' + a.archived : ''}
          </p>
          <p className={styles.text}>{m.description}</p>
          <p className={styles.text}>{m.successDefinition}</p>
          <p>
            {mi.assignee}: {m.assigneeName ?? mi.shared}
          </p>
        </div>
      ))}
      <h4>{rv.voices}</h4>
      {s.contributions.map((c) => (
        <p key={c.id} className={styles.text}>
          <strong>{c.authorName}: </strong>
          {c.body}
        </p>
      ))}
    </section>
  );
}
