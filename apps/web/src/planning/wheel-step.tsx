import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import { goalSchema, type GoalInput } from '@kompass/contracts/annual';
import { taskSchema } from '@kompass/contracts/everyday';
import {
  weeklyContext,
  weeklyView,
  weeklyPlanInput,
  weeklyPlanSchema,
  weekRange,
  type WeeklyPlan,
} from '@kompass/contracts/weekly';
import { api, ApiError } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { ErrorNotice, Loading } from '../account/shared';
import { wm } from '../weekly/messages';
import { m, stepMessages as s } from './messages';
import { styles } from './shared';
import css from './wheel.module.css';

type Kind = keyof typeof s.kinds;
type Scope = { step: string; workspace: WorkspaceSummary; session: Session };

function appendPriority(plan: WeeklyPlan | null, title: string) {
  return weeklyPlanInput.parse({
    expectedVersion: plan?.version ?? 0,
    reflection: plan?.reflection ?? '',
    focus: plan?.focus ?? '',
    recovery: plan?.recovery ?? '',
    priorities: [
      ...(plan?.priorities ?? []),
      {
        id: crypto.randomUUID(),
        title,
        why: '',
        areaId: null,
        roleId: null,
        valueId: null,
        goalId: null,
      },
    ],
  });
}

function useWeekPreview(actor: string, id: string, enabled: boolean) {
  const root = '/api/workspaces/' + id;
  const query = useQuery({
    queryKey: ['wheel-week', actor, id],
    enabled,
    queryFn: async ({ signal }) => {
      const { currentWeek } = await api(
        root + '/weekly/context',
        weeklyContext,
        undefined,
        signal,
      );
      const { plan } = await api(
        root + '/weekly/' + currentWeek,
        weeklyView,
        undefined,
        signal,
      );
      return { week: currentWeek, plan };
    },
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  return query;
}

function WeekPreview({
  query,
  full,
  workspace,
}: {
  query: ReturnType<typeof useWeekPreview>;
  full: boolean;
  workspace: string;
}) {
  if (query.error)
    return (
      <ErrorNotice error={query.error} retry={() => void query.refetch()} />
    );
  if (!query.data || query.isFetching) return <Loading />;
  const { week, plan } = query.data;
  return (
    <div>
      <strong>{wm.week(week, weekRange(week).lastDate)}</strong>
      {plan?.priorities.length ? (
        <ol>
          {plan.priorities.map((p) => (
            <li key={p.id}>{p.title}</li>
          ))}
        </ol>
      ) : (
        <p>{wm.noPriorities}</p>
      )}
      {full && (
        <p role="status">
          {s.full}{' '}
          <Link to={'/workspaces/' + workspace + '/week/' + week}>
            {s.kinds.week.link}
          </Link>
        </p>
      )}
    </div>
  );
}

export function WheelStep(props: Scope) {
  const [mode, setMode] = useState<'idle' | 'open' | 'cancelled'>('idle');
  return mode === 'open' ? (
    <StepForm {...props} cancel={() => setMode('cancelled')} />
  ) : (
    <Button autoFocus={mode === 'cancelled'} onClick={() => setMode('open')}>
      {s.start}
    </Button>
  );
}

function StepForm({
  step,
  workspace,
  session,
  cancel,
}: Scope & { cancel: () => void }) {
  const client = useQueryClient();
  const actor = session.user!.id;
  const id = workspace.id;
  const root = '/api/workspaces/' + id;
  const [kind, setKind] = useState<Kind | ''>('');
  const [title, setTitle] = useState(step.trim().replace(/\s+/g, ' '));
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<'conflict' | 'unknown'>();
  const [saved, setSaved] = useState('');
  const weekly = kind === 'week';
  const query = useWeekPreview(actor, id, weekly && !saved);
  const preview =
    weekly && !query.isFetching && !query.error ? query.data : undefined;
  const full = (preview?.plan?.priorities.length ?? 0) >= 7;
  const destination = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (saved && document.activeElement === document.body)
      destination.current?.focus();
  }, [saved]);
  const group = workspace.kind === 'group';
  const ready =
    !!title.trim() &&
    title.length <= 80 &&
    (!group || confirmed) &&
    (!weekly || (!!preview && !full)) &&
    !failure &&
    !saving;
  const link = (target: string) => (
    <Link ref={destination} to={'/workspaces/' + id + '/' + target}>
      {kind && s.kinds[kind].link}
    </Link>
  );

  async function save() {
    if (!kind || !ready) return;
    const post = (body: object) => ({
      method: 'POST' as const,
      csrf: session.csrfToken,
      body,
    });
    const text = title.trim();
    setSaving(true);
    try {
      if (kind === 'tasks') {
        await api(root + '/tasks', taskSchema, post({ title: text }));
      } else if (kind === 'goals') {
        const goal: GoalInput = {
          title: text,
          type: 'qualitative',
          status: 'planned',
          areaId: null,
          description: '',
          motivation: '',
          progressNote: '',
          baseline: null,
          current: null,
          target: null,
          unit: '',
        };
        await api(root + '/goals', goalSchema, post(goal));
      } else if (preview) {
        await api(
          root + '/weekly/' + preview.week,
          weeklyPlanSchema,
          post(appendPriority(preview.plan, text)),
        );
      } else return;
      const keys =
        kind === 'week'
          ? ['weekly']
          : kind === 'goals'
            ? ['goals', 'visual-overview']
            : ['everyday', 'everyday-summary', 'overview-tasks'];
      for (const key of keys)
        void client.invalidateQueries({ queryKey: [key, actor, id] });
      setSaved(preview ? 'week/' + preview.week : kind);
    } catch (error) {
      setConfirmed(false);
      setFailure(
        weekly && error instanceof ApiError && error.status === 409
          ? 'conflict'
          : 'unknown',
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className={css.step} aria-label={s.start}>
      <h3>{s.start}</h3>
      {saved && kind ? (
        <>
          <p role="status">{s.kinds[kind].done}</p>
          {link(saved)}
        </>
      ) : (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset className={styles.formFields} disabled={saving}>
            <Select
              autoFocus
              label={s.choose}
              hint={group ? s.group(workspace.name) : s.private}
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as Kind | '');
                setConfirmed(false);
                setFailure(undefined);
              }}
            >
              <option value="">{s.placeholder}</option>
              {Object.entries(s.kinds).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </Select>
            {kind && (
              <>
                <Field
                  label={wm.heading}
                  hint={s.hint}
                  value={title}
                  required
                  maxLength={80}
                  {...(title.length > 80 ? { error: s.long } : {})}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setConfirmed(false);
                  }}
                />
                {weekly && (
                  <WeekPreview query={query} full={full} workspace={id} />
                )}
                {group && (
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      required
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    {s.confirm(workspace.name)}
                  </label>
                )}
              </>
            )}
          </fieldset>
          {failure === 'conflict' && (
            <div role="alert">
              <p>{wm.conflict}</p>
              <Button
                onClick={() => {
                  setFailure(undefined);
                  void query.refetch();
                }}
              >
                {m.reload}
              </Button>
            </div>
          )}
          {failure === 'unknown' && (
            <div role="alert">
              {s.check} {link(preview ? 'week/' + preview.week : kind)}
            </div>
          )}
          <div className={styles.actions}>
            {kind && (
              <Button type="submit" disabled={!ready} aria-busy={saving}>
                {saving ? m.saving : s.kinds[kind].save}
              </Button>
            )}
            <Button disabled={saving} onClick={cancel}>
              {m.cancel}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
