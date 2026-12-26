import { Link } from 'react-router';
import type { Handoff } from '@kompass/contracts/calendar';
import { addDays, calendarPath, dateLabel } from './dates';
import { rangeLabel, weekday, weekNumber } from './week';
import { rides as m } from './handoff-messages';
import css from './handoffs.module.css';
export const kinds = ['dropoff', 'pickup'] as const;
export const datesOf = (week: string) =>
  Array.from({ length: 7 }, (_, i) => addDays(week, i));
export const weekTitle = (week: string) =>
  m.week(weekNumber(week)) + ' · ' + rangeLabel(week, addDays(week, 6));
export function SlotLabel({
  slot,
  members,
}: {
  slot: Handoff | undefined;
  members: { id: string }[];
}) {
  if (!slot) return <span className={css.muted}>{m.undecided}</span>;
  if (!slot.assigneeId) return <span className={css.muted}>{m.off}</span>;
  const departed = !members.some((person) => person.id === slot.assigneeId);
  return (
    <span>
      {[slot.name, slot.time, departed ? m.departed : null]
        .filter(Boolean)
        .join(' · ')}
    </span>
  );
}
type Props = { week: string; slots: Handoff[]; members: { id: string }[] };
export function HandoffTable({ week, slots, members }: Props) {
  const dates = datesOf(week);
  const cell = (date: string, kind: Handoff['kind']) => (
    <td key={date + kind}>
      <SlotLabel
        slot={slots.find((s) => s.date === date && s.kind === kind)}
        members={members}
      />
    </td>
  );
  const day = (date: string, scope: 'col' | 'row') => (
    <th key={date} scope={scope} aria-label={dateLabel(date)}>
      {weekday(date)} {Number(date.slice(8))}
    </th>
  );
  return (
    <div className={css.matrix}>
      <table className={css.wide} aria-label={weekTitle(week)}>
        <thead>
          <tr>
            <th scope="col">{m.day}</th>
            {dates.map((date) => day(date, 'col'))}
          </tr>
        </thead>
        <tbody>
          {kinds.map((kind) => (
            <tr key={kind}>
              <th scope="row">{m[kind]}</th>
              {dates.map((date) => cell(date, kind))}
            </tr>
          ))}
        </tbody>
      </table>
      <table className={css.narrow} aria-label={weekTitle(week)}>
        <thead>
          <tr>
            <th scope="col">{m.day}</th>
            {kinds.map((kind) => (
              <th scope="col" key={kind}>
                {m[kind]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map((date) => (
            <tr key={date}>
              {day(date, 'row')}
              {kinds.map((kind) => cell(date, kind))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function WeeklyHandoffs({
  workspace,
  ...props
}: Props & { workspace: string }) {
  return (
    <section aria-label={m.title} className={css.board}>
      <h2>{m.title}</h2>
      {props.slots.length > 0 ? <HandoffTable {...props} /> : <p>{m.empty}</p>}
      <Link to={calendarPath(workspace, props.week, 'week')}>{m.calendar}</Link>
    </section>
  );
}
