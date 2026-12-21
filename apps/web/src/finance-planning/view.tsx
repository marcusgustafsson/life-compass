import { Button } from '@kompass/design-system';
import type { PlanningTotal } from '@kompass/contracts/finance-planning';
import { money } from '../finance/view';
import { styles } from '../planning/shared';
import type { RecordValue } from './model';
import { pm } from './messages';
import css from './styles.module.css';
export function PlanningTotals({ totals }: { totals: PlanningTotal[] }) {
  return (
    <div className={css.totals}>
      {totals.map((row) => (
        <section
          key={row.currency}
          className={css.total}
          aria-label={pm.total(row.currency)}
        >
          <h2>{row.currency}</h2>
          <dl>
            {(
              ['monthlySavings', 'plannedExpenses', 'overdueExpenses'] as const
            ).map((key) => (
              <div key={key}>
                <dt>{pm[key]}</dt>
                <dd>{money(row[key], row.currency)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
export function RecordCard({
  row,
  pending,
  edit,
  toggle,
  archive,
}: {
  row: RecordValue;
  pending: boolean;
  edit?: () => void;
  toggle?: () => void;
  archive: () => void;
}) {
  const savings = 'paused' in row;
  return (
    <article aria-label={row.title} className={css.item}>
      <h3>{row.title}</h3>
      <p>
        {money(row.amount, row.currency)}
        {savings ? ' · ' + pm.perMonth : ''}
      </p>
      <p>
        {savings
          ? row.startMonth + ' → ' + (row.endMonth ?? pm.ongoing)
          : row.date}
      </p>
      <p>
        <span className={css.status}>
          {savings
            ? row.paused
              ? pm.paused
              : pm.active
            : row.completed
              ? pm.completed
              : pm.open}
        </span>
      </p>
      {row.note && <p className={css.note}>{row.note}</p>}
      <div className={styles.actions}>
        {edit && (
          <Button disabled={pending} onClick={edit}>
            {pm.edit}
          </Button>
        )}
        {toggle && (
          <Button disabled={pending} onClick={toggle}>
            {savings
              ? row.paused
                ? pm.resume
                : pm.pause
              : row.completed
                ? pm.reopen
                : pm.complete}
          </Button>
        )}
        <Button disabled={pending} onClick={archive}>
          {row.archived ? pm.restore : pm.archive}
        </Button>
      </div>
    </article>
  );
}
