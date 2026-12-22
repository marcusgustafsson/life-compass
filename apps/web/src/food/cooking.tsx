import { useState } from 'react';
import type { Content } from '@kompass/contracts/food';
import { Field } from '@kompass/design-system';
import { styles } from '../planning/shared';
import { scale } from './portions';
import { f } from './messages';
import css from './food.module.css';
export function Cooking({
  recipe: r,
  initialServings,
}: {
  recipe: Content;
  initialServings?: number;
}) {
  const [value, setValue] = useState(String(initialServings ?? r.servings));
  const servings = Number(value);
  const valid = Number.isInteger(servings) && servings >= 1 && servings <= 100;
  return (
    <>
      <div className={css.intro}>
        {r.description && <p className={styles.text}>{r.description}</p>}
        <div className={css.tools}>
          {r.prep + r.cook > 0 && (
            <>
              <strong>
                {f.total} {f.minutes(r.prep + r.cook)}
              </strong>
              <span>
                {f.prepTime} {f.minutes(r.prep)}
              </span>
              <span>
                {f.cookTime} {f.minutes(r.cook)}
              </span>
            </>
          )}
          {[...r.categories, ...r.tags].join(' · ')}
          {r.source && (
            <a href={r.source} rel="noreferrer noopener" target="_blank">
              {f.openSource}
            </a>
          )}
        </div>
      </div>
      <div className={css.cooking}>
        <section className={styles.card}>
          <h2>{f.ingredients}</h2>
          <Field
            label={f.servings}
            type="number"
            min={1}
            max={100}
            value={value}
            aria-invalid={!valid}
            aria-describedby={valid ? undefined : 'portion-error'}
            onChange={(e) => setValue(e.target.value)}
            hint={f.portionHint}
          />
          {!valid ? (
            <p role="alert" id="portion-error">
              {f.invalidPortions}
            </p>
          ) : (
            <ul key={servings} className={css.ingredients}>
              {r.ingredients.map((row, i) => (
                <li key={i}>
                  <label>
                    <input type="checkbox" />
                    <span>
                      {row.name}
                      <small>
                        {[
                          row.preparation,
                          row.note,
                          row.optional ? f.optionalLabel : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </span>
                    <strong>
                      {row.unit
                        ? scale(row.quantity, r.servings, servings) +
                          ' ' +
                          f.units[row.unit]
                        : f.toTaste}
                    </strong>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={styles.card}>
          <h2>{f.instructions}</h2>
          <ol className={css.steps}>
            {r.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
