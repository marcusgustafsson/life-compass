import { useHousehold } from './household';
import { useState } from 'react';
import { Button, Select } from '@kompass/design-system';
import { categories } from './examples';
import { m, labels } from './copy';
import { roles, assign, type Area, type Roles } from './model';
import { Avatar, count, Modal } from './shared';
import css from './style.module.css';

export type Proposal = {
  source: Area;
  today: Roles;
  future?: Roles | undefined;
};
export type Review = { steps: Proposal[]; index: number };
export function Summary({
  steps,
  back,
}: {
  steps: Proposal[];
  back?: (i: number) => void;
}) {
  const { label } = useHousehold();
  const roleLine = (r: Roles) => roles.map((key) => label(r[key])).join(' · ');
  return (
    <>
      <p>{roles.map((key) => labels[key]).join(' · ')}</p>
      {steps.map(({ source, today, future }, i) => (
        <section className={css.inset} key={source.id}>
          <div className={css.bar}>
            <h3>{source.name}</h3>
            {back && (
              <button className={css.link} onClick={() => back(i)}>
                {m.edit}
              </button>
            )}
          </div>
          <small>{m.today}</small>
          <p>{roleLine(today)}</p>
          <small>{m.future}</small>
          <strong>{future ? roleLine(future) : m.samePlan}</strong>
        </section>
      ))}
    </>
  );
}
function Picker({
  values,
  questions,
  set,
}: {
  values: Roles;
  questions: Record<keyof Roles, string>;
  set: (roles: Roles) => void;
}) {
  const { options, label, ids } = useHousehold();
  return (
    <div className={css.stack}>
      {roles.map((key, i) => (
        <fieldset key={key}>
          <legend>{questions[key]}</legend>
          <div className={css.chips}>
            {options.map((w) => (
              <button
                key={w}
                aria-pressed={values[key] === w}
                onClick={() =>
                  set(
                    i === 0 &&
                      values.owner === values.plan &&
                      values.do === values.owner
                      ? assign(w)
                      : { ...values, [key]: w },
                  )
                }
              >
                {ids.includes(w) && <Avatar who={w} />}
                {w === 'later' ? m.later : label(w)}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
function focusStep(node: HTMLDivElement | null) {
  if (!node) return;
  const dialog = node.closest('dialog');
  if (dialog) dialog.scrollTop = 0;
  node
    .querySelector<HTMLElement>('[tabindex="-1"]')
    ?.focus({ preventScroll: true });
}
export function Guide({
  areas,
  selection,
  draft,
  close,
  pause,
  confirm,
}: {
  areas: Area[];
  selection: Area[];
  draft: Review | null;
  close: () => void;
  pause: (r: Review) => void;
  confirm: (s: Proposal[]) => void;
}) {
  const { live, options } = useHousehold();
  const sets = [
    { label: m.selection, list: selection },
    { label: m.quick, list: areas.slice(0, 3) },
    { label: m.unowned, list: areas.filter((a) => a.roles.owner === 'later') },
    ...categories.map((label, i) => ({
      label,
      list: areas.filter((a) => a.category === i),
    })),
  ];
  const [scope, setScope] = useState(
    selection.length === areas.length || !selection.length ? 1 : 0,
  );
  const [review, set] = useState(draft);
  const [blank, startBlank] = useState(false);
  const group = sets[scope]!;
  if (!review)
    return (
      <Modal title={m.guide} close={close}>
        <p>{live ? m.guideStart : m.startHelp}</p>
        <label className={css.check}>
          <input
            type="checkbox"
            checked={blank}
            onChange={(e) => startBlank(e.target.checked)}
          />
          {m.first}
        </label>
        {blank && <small>{m.blankHint}</small>}
        <Select
          value={scope}
          onChange={(e) => setScope(Number(e.target.value))}
          label={m.scope}
        >
          {sets.map(({ list, label }, i) => (
            <option key={i} value={i} disabled={!list.length}>
              {label} · {count(list.length)}
            </option>
          ))}
        </Select>
        <p>
          {group.list
            .slice(0, 4)
            .map((a) => a.name)
            .join(', ')}
          {group.list.length > 4 ? ' …' : ''}
        </p>
        <Button
          className={css.primary}
          onClick={() =>
            set({
              steps: group.list.map((source) => ({
                source,
                today: blank ? assign('later') : source.roles,
              })),
              index: 0,
            })
          }
        >
          {m.start}
        </Button>
      </Modal>
    );
  const { steps, index } = review;
  const step = steps[index];
  const stale = steps.some(
    (s) =>
      !areas.some(
        (a) =>
          a.id === s.source.id &&
          a.name === s.source.name &&
          a.minutes === s.source.minutes &&
          a.category === s.source.category &&
          roles.every(
            (k) =>
              a.roles[k] === s.source.roles[k] &&
              options.includes(s.today[k]) &&
              (!s.future || options.includes(s.future[k])),
          ),
      ),
  );
  const move = (n: number) => set({ ...review, index: n });
  const update = (s: Proposal) =>
    set({ index, steps: steps.map((v, i) => (i === index ? s : v)) });
  const stop = () => pause(review);
  return (
    <Modal title={step ? m.guide : m.summaryTitle} close={stop}>
      <div className={css.stack} key={index} ref={focusStep}>
        {step ? (
          <>
            <small>
              {m.step} {index + 1} {m.of} {steps.length} ·{' '}
              {categories[step.source.category]}
            </small>
            <progress
              value={index + 1}
              max={steps.length}
              aria-label={m.step}
            />
            <h3 className={css.display} tabIndex={-1}>
              {step.source.name}
            </h3>
            <Picker
              values={step.today}
              questions={m.nowQuestions}
              set={(today) => update({ ...step, today })}
            />
            <div className={css.inset}>
              <h3>{m.future}</h3>
              <div className={css.chips}>
                <button
                  aria-pressed={!step.future}
                  onClick={() =>
                    update({ source: step.source, today: step.today })
                  }
                >
                  {m.unchanged}
                </button>
                <button
                  aria-pressed={!!step.future}
                  onClick={() =>
                    update({ ...step, future: step.future ?? step.today })
                  }
                >
                  {m.different}
                </button>
              </div>
              {step.future && (
                <Picker
                  values={step.future}
                  questions={m.futureQuestions}
                  set={(future) => update({ ...step, future })}
                />
              )}
            </div>
          </>
        ) : (
          <>
            <p tabIndex={-1}>{m.summaryHelp}</p>
            <Summary steps={steps} back={move} />
          </>
        )}
        {stale && <p role="alert">{m.conflict}</p>}
        <div className={css.actions}>
          {index > 0 && (
            <Button onClick={() => move(index - 1)}>{m.back}</Button>
          )}
          {step ? (
            <Button className={css.primary} onClick={() => move(index + 1)}>
              {index === steps.length - 1 ? m.summary : m.next}
            </Button>
          ) : (
            <Button
              disabled={stale}
              className={css.primary}
              onClick={() => confirm(steps)}
            >
              {m.confirm}
            </Button>
          )}
          <Button onClick={stop}>{m.pause}</Button>
          <button className={css.link} onClick={close}>
            {m.stop}
          </button>
        </div>
      </div>
    </Modal>
  );
}
