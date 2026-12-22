import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Button, Field } from '@kompass/design-system';
import {
  planningView,
  financeMonth,
} from '@kompass/contracts/finance-planning';
import type { CapitalAssumptions } from '@kompass/contracts/capital-scenarios';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { money } from '../finance/view';
import {
  buildSavingsPreview,
  sameSavingsPreview,
  savingsEligibility,
  type SavingsPreview,
} from './savings-input-model';
import { sim } from './savings-input-messages';
import css from './styles.module.css';
type View = z.infer<typeof planningView>;
export function SavingsInput({
  workspace,
  currency,
  currentMonthly,
  onApply,
  cancel,
}: {
  workspace: string;
  currency: CapitalAssumptions['currency'];
  currentMonthly: string;
  onApply: (preview: SavingsPreview, focus: boolean) => void;
  cancel: () => void;
}) {
  const [data, setData] = useState<View>(),
    [selected, setSelected] = useState<string[]>([]),
    [month, setMonth] = useState(''),
    [monthError, setMonthError] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>(),
    [changed, setChanged] = useState(false);
  const life = useRef(new AbortController()),
    busy = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    monthField = useRef<HTMLInputElement>(null),
    focusRevision = useRef(0),
    retryIntent = useRef<{ month: string | undefined; reset: boolean }>({
      month: undefined,
      reset: false,
    });
  const eligible = (view: View, ids: string[]) =>
    ids.filter((id) =>
      view.savings.some(
        (r) =>
          r.id === id && !savingsEligibility(r, view.context.month, currency),
      ),
    );
  const read = async (requested: string | undefined, signal: AbortSignal) => {
    const view = await api(
      '/api/workspaces/' +
        workspace +
        '/finance/planning' +
        (requested ? '?month=' + requested : ''),
      planningView,
      undefined,
      signal,
    );
    if (view.savings.some((row) => row.workspaceId !== workspace))
      throw Error('INVALID_SCOPE');
    return view;
  };
  async function act(
    action: (signal: AbortSignal, focus: number) => Promise<void>,
  ) {
    if (busy.current) return;
    busy.current = true;
    const signal = life.current.signal,
      focus = focusRevision.current;
    setPending(true);
    try {
      await action(signal, focus);
      // Failed source content stays hidden until a fresh read succeeds.
      if (!signal.aborted) setError(undefined);
    } catch (e) {
      if (!signal.aborted) {
        setError(e);
        if (accessDenied(e)) window.dispatchEvent(new Event(accessChanged));
      }
    } finally {
      if (!signal.aborted) {
        busy.current = false;
        setPending(false);
      }
    }
  }
  const load = (requested?: string, reset = false) =>
    void act(async (signal) => {
      retryIntent.current = { month: requested, reset };
      const fresh = await read(requested, signal);
      if (signal.aborted) return;
      const ids = reset ? [] : eligible(fresh, selected);
      let altered = false;
      if (!reset && data && selected.length) {
        try {
          altered = !sameSavingsPreview(
            buildSavingsPreview(
              data.savings,
              selected,
              data.context.month,
              currency,
              workspace,
            ),
            buildSavingsPreview(
              fresh.savings,
              ids,
              fresh.context.month,
              currency,
              workspace,
            ),
          );
        } catch {
          altered = true;
        }
      }
      setData(fresh);
      setMonth(fresh.context.month);
      setSelected(ids);
      setChanged(altered);
      setMonthError(false);
    });
  useEffect(() => {
    life.current = new AbortController();
    busy.current = false;
    heading.current?.focus();
    const focused = () => focusRevision.current++;
    document.addEventListener('focusin', focused);
    load();
    return () => {
      life.current.abort();
      document.removeEventListener('focusin', focused);
    };
    // This panel is remounted for each calculator scope/open operation.
  }, []);
  let preview: SavingsPreview | undefined,
    problem = '';
  if (data && selected.length) {
    try {
      preview = buildSavingsPreview(
        data.savings,
        selected,
        data.context.month,
        currency,
        workspace,
      );
    } catch (e) {
      problem =
        e instanceof Error && e.message === 'LIMIT' ? sim.limit : sim.invalid;
    }
  }
  const verify = () =>
    void act(async (signal, focus) => {
      if (!data || !preview || month !== data.context.month) return;
      retryIntent.current = { month: data.context.month, reset: false };
      const previous = preview,
        fresh = await read(data.context.month, signal);
      if (signal.aborted) return;
      const ids = eligible(fresh, selected);
      setData(fresh);
      setSelected(ids);
      let next: SavingsPreview | undefined;
      try {
        next = buildSavingsPreview(
          fresh.savings,
          ids,
          fresh.context.month,
          currency,
          workspace,
        );
      } catch {
        /* Fresh ineligible/oversized selections must be reviewed. */
      }
      if (!next || !sameSavingsPreview(previous, next)) {
        setChanged(true);
        return;
      }
      onApply(next, focus === focusRevision.current);
    });
  return (
    <section className={css.card} aria-label={sim.title}>
      <h2 tabIndex={-1} ref={heading}>
        {sim.title}
      </h2>
      <p>{sim.intro}</p>
      <p>{sim.constant}</p>
      <p className={css.note}>{sim.persistence}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!financeMonth.safeParse(month).success) {
            setMonthError(true);
            monthField.current?.focus();
            return;
          }
          load(month, true);
        }}
      >
        <div className={css.actions}>
          <Field
            ref={monthField}
            type="month"
            label={sim.month}
            hint={sim.monthHint}
            value={month}
            min="1900-01"
            max="2200-12"
            disabled={pending || !data}
            onChange={(e) => {
              setMonth(e.target.value);
              setMonthError(false);
            }}
          />
          <Button type="submit" disabled={pending || !data}>
            {sim.showMonth}
          </Button>
        </div>
        {monthError && <p role="alert">{sim.invalidMonth}</p>}
      </form>
      {pending && <p role="status">{data ? sim.checking : sim.loading}</p>}
      {error ? (
        <div role="alert">
          <p>{sim.failed}</p>
          <Button
            disabled={pending}
            onClick={() =>
              load(retryIntent.current.month, retryIntent.current.reset)
            }
          >
            {sim.retry}
          </Button>
        </div>
      ) : (
        data && (
          <>
            <p>
              {sim.period(data.context.month, currency, data.context.timeZone)}
            </p>
            <fieldset className={css.sourceChoices} disabled={pending}>
              <legend>{sim.choose}</legend>
              {data.savings.length === 0 && <p>{sim.empty}</p>}
              {data.savings.map((row) => {
                const reason = savingsEligibility(
                  row,
                  data.context.month,
                  currency,
                );
                return (
                  <label key={row.id} className={css.sourceChoice}>
                    <input
                      type="checkbox"
                      checked={selected.includes(row.id)}
                      disabled={!!reason}
                      onChange={(e) => {
                        setSelected((ids) =>
                          e.target.checked
                            ? [...ids, row.id]
                            : ids.filter((id) => id !== row.id),
                        );
                        setChanged(false);
                      }}
                    />
                    <span>
                      <strong>{row.title}</strong>
                      <span>
                        {money(row.amount, row.currency)} ·{' '}
                        {sim.range(row.startMonth, row.endMonth)}
                      </span>
                      {reason && <span>{sim.exclusions[reason]}</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
            {(changed || problem) && (
              <div role="alert">
                {changed && <p>{sim.changed}</p>}
                {problem && <p>{problem}</p>}
              </div>
            )}
            <dl className={css.sourceSummary}>
              <dt>{sim.current}</dt>
              <dd>
                {currentMonthly} {currency}
              </dd>
              <dt>{sim.total}</dt>
              <dd>{preview ? money(preview.amount, currency) : '—'}</dd>
            </dl>
          </>
        )
      )}
      <div className={css.actions}>
        <Button
          disabled={
            pending || !!error || !preview || month !== data?.context.month
          }
          onClick={verify}
        >
          {sim.apply}
        </Button>
        <Button onClick={cancel}>{sim.cancel}</Button>
      </div>
    </section>
  );
}
export function SavingsSource({ preview }: { preview: SavingsPreview }) {
  return (
    <section className={css.card} aria-label={sim.source}>
      <h2>{sim.source}</h2>
      <p>{sim.sourcePeriod(preview.month)}</p>
      <ul>
        {preview.plans.map((row) => (
          <li key={row.id}>
            {row.title}: {money(row.amount, preview.currency)}
          </li>
        ))}
      </ul>
      <p>{sim.constant}</p>
      <p className={css.note}>{sim.persistence}</p>
    </section>
  );
}
