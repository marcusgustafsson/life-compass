import { IdeaPicker } from '../direction/ideas';
import { useQuery } from '@tanstack/react-query';
import { aspirations } from '@kompass/contracts/exercises';
import { x } from './exercise-messages';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { gm } from './goal-messages';
import { useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  goalType,
  status,
  type AnnualPlan,
  type Goal,
  type PlanInput,
  type GoalInput,
} from '@kompass/contracts/annual';
import type { CompassItem } from '@kompass/contracts/planning';
import { SaveForm, styles, ReadError } from './shared';
import { a } from './annual-messages';
const value = (d: FormData, k: string) => String(d.get(k) ?? '');
type Scope = { actor: string; workspace: string };
function AspirationPicker({
  scope,
  pick,
}: {
  scope: Scope;
  pick: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ['aspirations', scope.actor, scope.workspace],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + scope.workspace + '/exercises/aspirations',
        aspirations,
        undefined,
        signal,
      ),
    enabled: open,
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  if (!open) return <Button onClick={() => setOpen(true)}>{x.import}</Button>;
  return (
    <div className={styles.form}>
      {query.isFetching ? (
        <Loading />
      ) : query.error ? (
        <ReadError error={query.error} retry={() => void query.refetch()} />
      ) : !query.data?.length ? (
        <p>{x.noIdeas}</p>
      ) : (
        <>
          <p>{x.importHint}</p>
          {query.data.map(({ title, aspiration }, i) => (
            <Button
              key={i}
              onClick={() => {
                pick(aspiration);
                setOpen(false);
              }}
            >
              {title} · {aspiration}
            </Button>
          ))}
        </>
      )}
      <Button onClick={() => setOpen(false)}>{x.cancel}</Button>
    </div>
  );
}
export function PlanForm({
  scope,
  plan,
  save,
  reload,
  cancel,
}: {
  scope: Scope;
  plan: AnnualPlan | null;
  save: (input: PlanInput) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
  const [fields, setFields] = useState<Record<string, string>>(() => ({
    vision: plan?.vision ?? '',
    theme: plan?.theme ?? '',
    priorities: plan?.priorities ?? '',
    more: plan?.more ?? '',
    less: plan?.less ?? '',
    ...Object.fromEntries(
      (plan?.quarters ?? []).map((q) => [
        'priorities' + q.quarter,
        q.priorities,
      ]),
    ),
  }));
  const vision = fields.vision ?? '';
  const set = (key: string, text: string) =>
    setFields((old) => ({ ...old, [key]: text }));
  const append = (key: string, text: string) => {
    const next = fields[key] ? fields[key] + '\n' + text : text;
    if (next.length > 4000) return false;
    set(key, next);
    return true;
  };
  return (
    <section className={styles.card}>
      <p>{a.guide}</p>
      <SaveForm
        label={a.save}
        reload={reload}
        action={(d) =>
          save({
            timeZone: value(d, 'timeZone'),
            vision: value(d, 'vision'),
            theme: value(d, 'theme'),
            priorities: value(d, 'priorities'),
            more: value(d, 'more'),
            less: value(d, 'less'),
            quarters: [1, 2, 3, 4].map((quarter) => ({
              quarter,
              theme: value(d, 'theme' + quarter),
              priorities: value(d, 'priorities' + quarter),
            })),
          })
        }
        secondary={
          <Button type="button" onClick={cancel}>
            {a.cancel}
          </Button>
        }
      >
        <IdeaPicker
          scope={scope}
          pick={(entry, key) => append(key, entry.text)}
        />
        <Textarea
          label={a.vision}
          name="vision"
          maxLength={4000}
          value={vision}
          onChange={(e) => set('vision', e.target.value)}
        />
        {vision.length <= 3919 && (
          <AspirationPicker
            scope={scope}
            pick={(text) => append('vision', text)}
          />
        )}
        {(['theme', 'priorities', 'more', 'less'] as const).map((k) => (
          <Textarea
            key={k}
            label={a[k]}
            name={k}
            maxLength={4000}
            value={fields[k] ?? ''}
            onChange={(e) => set(k, e.target.value)}
          />
        ))}
        <Field
          label={a.timeZone}
          name="timeZone"
          required
          maxLength={80}
          defaultValue={plan?.timeZone ?? 'Europe/Stockholm'}
        />
        {[1, 2, 3, 4].map((n) => (
          <fieldset key={n} className={styles.fieldset}>
            <legend>{a.quarter(n)}</legend>
            <Textarea
              label={a.quarterTheme}
              name={'theme' + n}
              maxLength={4000}
              defaultValue={
                plan?.quarters.find((q) => q.quarter === n)?.theme ?? ''
              }
            />
            <Textarea
              label={a.quarterPriorities}
              name={'priorities' + n}
              maxLength={4000}
              value={fields['priorities' + n] ?? ''}
              onChange={(e) => set('priorities' + n, e.target.value)}
            />
          </fieldset>
        ))}
      </SaveForm>
    </section>
  );
}
export function GoalForm({
  scope,
  goal,
  areas,
  assignees,
  save,
  reload,
  cancel,
}: {
  scope: Scope;
  goal: Goal | null;
  areas: CompassItem[];
  assignees: { id: string; name: string }[];
  save: (input: GoalInput) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
  const [name, setName] = useState(goal?.title ?? '');
  const [type, setType] = useState(goal?.type ?? 'qualitative');
  const [startDate, setStartDate] = useState(goal?.startDate ?? ''),
    [periodStart, setPeriodStart] = useState(goal?.periodStart ?? '');
  const amount = type === 'numeric' || type === 'financial';
  return (
    <section className={styles.card}>
      <SaveForm
        label={a.saveGoal}
        reload={reload}
        action={(d) =>
          save({
            type,
            title: value(d, 'title'),
            description: value(d, 'description'),
            motivation: value(d, 'motivation'),
            progressNote: value(d, 'progressNote'),
            areaId: value(d, 'areaId') || null,
            status: value(d, 'status') as GoalInput['status'],
            baseline: amount ? value(d, 'baseline').replace(',', '.') : null,
            current: amount ? value(d, 'current').replace(',', '.') : null,
            target: amount ? value(d, 'target').replace(',', '.') : null,
            unit: type === 'numeric' ? value(d, 'unit') : '',
            startDate: value(d, 'startDate') || null,
            targetDate: value(d, 'targetDate') || null,
            assigneeId: value(d, 'assigneeId') || null,
            currency: type === 'financial' ? value(d, 'currency') : null,
            periodStart: type === 'frequency' ? value(d, 'periodStart') : null,
            periodEnd: type === 'frequency' ? value(d, 'periodEnd') : null,
            currentCount:
              type === 'frequency' ? Number(value(d, 'currentCount')) : null,
            targetCount:
              type === 'frequency' ? Number(value(d, 'targetCount')) : null,
            updateReason: value(d, 'updateReason'),
          })
        }
        secondary={
          <Button type="button" onClick={cancel}>
            {a.cancel}
          </Button>
        }
      >
        <Select
          label={a.goalType}
          value={type}
          onChange={(e) => setType(e.target.value as Goal['type'])}
        >
          {goalType.options.map((t) => (
            <option key={t} value={t}>
              {a.types[t]}
            </option>
          ))}
        </Select>
        <Field
          label={a.goalTitle}
          name="title"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {!goal && !name && <AspirationPicker scope={scope} pick={setName} />}
        {(['description', 'motivation', 'progressNote'] as const).map((k) => (
          <Textarea
            key={k}
            label={a[k]}
            name={k}
            maxLength={4000}
            defaultValue={goal?.[k] ?? ''}
          />
        ))}
        <Select label={a.area} name="areaId" defaultValue={goal?.areaId ?? ''}>
          <option value="">{a.noArea}</option>
          {areas
            .filter(
              (x) =>
                x.kind === 'area' && (!x.archived || x.id === goal?.areaId),
            )
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
        </Select>
        <Select
          label={a.status}
          name="status"
          defaultValue={goal?.status ?? 'planned'}
        >
          {status.options.map((s) => (
            <option key={s} value={s}>
              {a.statuses[s]}
            </option>
          ))}
        </Select>
        <Field
          label={gm.startDate}
          name="startDate"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
        <Field
          label={gm.targetDate}
          name="targetDate"
          type="date"
          min={startDate || undefined}
          defaultValue={goal?.targetDate ?? ''}
        />
        <Select
          label={gm.assignee}
          name="assigneeId"
          defaultValue={goal?.assigneeId ?? ''}
        >
          <option value="">{gm.noAssignee}</option>
          {goal?.assigneeId &&
            !assignees.some((x) => x.id === goal.assigneeId) && (
              <option value={goal.assigneeId}>
                {goal.assigneeName} · {gm.former}
              </option>
            )}
          {assignees.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
        {amount && (
          <fieldset className={styles.fieldset}>
            <legend>{a.types[type]}</legend>
            <p>{type === 'financial' ? gm.financialHint : a.numericHint}</p>
            {(['baseline', 'current', 'target'] as const).map((k) => (
              <Field
                key={k}
                label={a[k]}
                name={k}
                inputMode="decimal"
                required
                pattern={
                  type === 'financial'
                    ? '-?(0|[1-9][0-9]{0,12})([.,][0-9]{1,2})?'
                    : '-?(0|[1-9][0-9]{0,12})([.,][0-9]{1,3})?'
                }
                defaultValue={goal?.[k] ?? ''}
              />
            ))}
            {type === 'financial' ? (
              <Field
                label={gm.currency}
                name="currency"
                required
                pattern="[A-Z]{3}"
                minLength={3}
                maxLength={3}
                defaultValue={goal?.currency ?? 'SEK'}
              />
            ) : (
              <Field
                label={a.unit}
                name="unit"
                maxLength={80}
                defaultValue={goal?.unit ?? ''}
              />
            )}
          </fieldset>
        )}
        {type === 'frequency' && (
          <fieldset className={styles.fieldset}>
            <legend>{a.types.frequency}</legend>
            <p>{gm.frequencyHint}</p>
            <Field
              label={gm.periodStart}
              name="periodStart"
              type="date"
              required
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
            />
            <Field
              label={gm.periodEnd}
              name="periodEnd"
              type="date"
              required
              min={periodStart || undefined}
              defaultValue={goal?.periodEnd ?? ''}
            />
            <Field
              label={gm.currentCount}
              name="currentCount"
              type="number"
              required
              min={0}
              max={1000000000}
              step={1}
              defaultValue={goal?.currentCount ?? 0}
            />
            <Field
              label={gm.targetCount}
              name="targetCount"
              type="number"
              required
              min={1}
              max={1000000000}
              step={1}
              defaultValue={goal?.targetCount ?? ''}
            />
          </fieldset>
        )}
        <Textarea label={gm.reason} name="updateReason" maxLength={2000} />
      </SaveForm>
    </section>
  );
}
