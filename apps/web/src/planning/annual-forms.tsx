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
import { SaveForm, styles } from './shared';
import { a } from './annual-messages';
const value = (d: FormData, k: string) => String(d.get(k) ?? '');
export function PlanForm({
  plan,
  save,
  reload,
  cancel,
}: {
  plan: AnnualPlan | null;
  save: (input: PlanInput) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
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
        {(['vision', 'theme', 'priorities', 'more', 'less'] as const).map(
          (k) => (
            <Textarea
              key={k}
              label={a[k]}
              name={k}
              maxLength={4000}
              defaultValue={plan?.[k] ?? ''}
            />
          ),
        )}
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
              defaultValue={
                plan?.quarters.find((q) => q.quarter === n)?.priorities ?? ''
              }
            />
          </fieldset>
        ))}
      </SaveForm>
    </section>
  );
}
export function GoalForm({
  goal,
  areas,
  save,
  reload,
  cancel,
}: {
  goal: Goal | null;
  areas: CompassItem[];
  save: (input: GoalInput) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
  const [type, setType] = useState(goal?.type ?? 'qualitative');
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
            baseline:
              type === 'numeric'
                ? value(d, 'baseline').replace(',', '.')
                : null,
            current:
              type === 'numeric' ? value(d, 'current').replace(',', '.') : null,
            target:
              type === 'numeric' ? value(d, 'target').replace(',', '.') : null,
            unit: type === 'numeric' ? value(d, 'unit') : '',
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
          defaultValue={goal?.title ?? ''}
        />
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
        {type === 'numeric' && (
          <fieldset className={styles.fieldset}>
            <legend>{a.types.numeric}</legend>
            <p>{a.numericHint}</p>
            {(['baseline', 'current', 'target'] as const).map((k) => (
              <Field
                key={k}
                label={a[k]}
                name={k}
                inputMode="decimal"
                required
                pattern="-?(0|[1-9][0-9]{0,12})([.,][0-9]{1,3})?"
                defaultValue={goal?.[k] ?? ''}
              />
            ))}
            <Field
              label={a.unit}
              name="unit"
              maxLength={80}
              defaultValue={goal?.unit ?? ''}
            />
          </fieldset>
        )}
      </SaveForm>
    </section>
  );
}
