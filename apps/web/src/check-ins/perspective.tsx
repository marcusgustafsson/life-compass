import type { Perspective as Values } from '@kompass/contracts/check-ins';
import { t } from './messages';
import css from './style.module.css';

export function Perspective({ value }: { value: Values }) {
  return (
    <div className={css.values}>
      <time dateTime={value.day}>{value.day}</time>
      <div className={css.row}>
        <strong>{t.moods[value.mood]}</strong>
        {value.energy !== null && <span>{t.energyOf(value.energy)}</span>}
      </div>
      {!!value.needs.length && (
        <ul className={css.chips}>
          {value.needs.map((need) => (
            <li key={need}>{t.needs[need]}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
