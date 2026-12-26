import { c } from './conversation-messages';
import type { ClassicKind } from '@kompass/contracts/exercises';
import { guides, x } from './exercise-messages';
import css from './exercise.module.css';

export function ExerciseGuide({
  conversation,
  kind,
  step,
}: {
  conversation: boolean;
  kind: ClassicKind;
  step: number;
}) {
  const guide = conversation ? c.guide : guides[kind];
  return (
    <div className={css.guidance}>
      <ol className={css.steps} aria-label={x.guide}>
        {guide.map(([title, description], i) => (
          <li key={title} aria-current={step === i + 1 ? 'step' : undefined}>
            <span aria-hidden="true">{i + 1}</span>
            <div>
              <strong>{title}</strong>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className={css.example}>
        <strong>{x.example}</strong> · {guide[step - 1]![2]}
      </p>
    </div>
  );
}
