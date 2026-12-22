import { weeklyHours, type ExerciseEntry } from '@kompass/contracts/exercises';
import { Field } from '@kompass/design-system';
import { x } from './exercise-messages';
import css from './exercise.module.css';

export function Hours({
  check,
  entry,
  patch,
}: {
  check: boolean;
  entry: ExerciseEntry;
  patch: (fields: Partial<ExerciseEntry>) => void;
}) {
  return (
    <div className={css.hourFields}>
      {(['hours', 'idealHours'] as const).map((field) => (
        <Field
          key={field}
          label={x[field]}
          {...(check && !weeklyHours.safeParse(entry[field] ?? '').success
            ? { error: x.invalidHours }
            : {})}
          inputMode="decimal"
          maxLength={6}
          value={entry[field] ?? ''}
          onChange={(e) => patch({ [field]: e.target.value })}
        />
      ))}
    </div>
  );
}
export function TimeComparison({ entry }: { entry: ExerciseEntry }) {
  const ref = entry.wheel;
  const series = [entry.hours, entry.idealHours].map((v) =>
    v ? Number(v.replace(',', '.')) : null,
  );
  const max = Math.max(1, ...series.map((v) => v ?? 0));
  return (
    <div className={css.comparison}>
      {ref && (
        <p>
          {x.importance} ·{' '}
          <strong>
            {ref.importance === null ? x.unrated : ref.importance + x.ofTen}
          </strong>{' '}
          · {ref.assessedOn}
        </p>
      )}
      {series.map((v, i) => (
        <div key={i} className={css.bar}>
          <span>{i === 0 ? x.now : x.wish}</span>
          <span aria-hidden="true">
            <i style={{ width: ((v ?? 0) / max) * 100 + '%' }} />
          </span>
          <strong>
            {v === null ? '—' : v.toLocaleString('sv-SE') + ' ' + x.hourUnit}
          </strong>
        </div>
      ))}
    </div>
  );
}
