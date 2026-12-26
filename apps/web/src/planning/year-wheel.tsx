import { inMonth } from '../family/year';
import { family } from '../family/messages';
import type { FamilyOccasion } from '@kompass/contracts/annual';
import type { Milestone } from '@kompass/contracts/annual';
import { mi } from './annual-messages';
import styles from './year-wheel.module.css';
export function YearWheel({
  familyEvents,
  year,
  rows,
  month,
  select,
}: {
  familyEvents: FamilyOccasion[];
  year: number;
  rows: Milestone[];
  month: number;
  select: (m: number) => void;
}) {
  return (
    <>
      {familyEvents.length > 0 && <p>{family.legend}</p>}
      <nav aria-label={mi.wheel} className={styles.wheel}>
        <span className={styles.center} aria-hidden="true">
          {mi.wheel}
        </span>
        {mi.months.map((name, index) => {
          const occasions = inMonth(familyEvents, year, index + 1).length;
          const count = rows.filter(
              (m) =>
                !m.archived && Number(m.targetDate.slice(5, 7)) === index + 1,
            ).length,
            angle = (index * Math.PI) / 6;
          return (
            <button
              key={name}
              type="button"
              className={styles.month}
              style={{
                left: `${50 + 42 * Math.sin(angle)}%`,
                top: `${50 - 42 * Math.cos(angle)}%`,
              }}
              data-family={occasions > 0 || undefined}
              aria-label={
                mi.monthLabel(name, count) +
                (occasions ? ' · ' + family.count(occasions) : '')
              }
              aria-pressed={month === index + 1}
              onClick={() => select(index + 1)}
            >
              <span aria-hidden="true">
                {name.slice(0, 3)}
                <br />
                {count}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
