import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  savingsInput,
  expenseInput,
  type SavingsInput,
  type ExpenseInput,
} from '@kompass/contracts/finance-planning';
import { ApiError } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { styles } from '../planning/shared';
import type { Kind, RecordValue } from './model';
import { pm } from './messages';
export function PlanningError({
  error,
  reload,
}: {
  error: unknown;
  reload?: () => void;
}) {
  if (error === undefined) return null;
  const message =
    error instanceof ApiError
      ? error.code === 'RANGE_TOO_LARGE'
        ? pm.limit
        : error.status === 409
          ? pm.conflict
          : error.status === 400
            ? pm.invalid
            : pm.failed
      : pm.failed;
  return (
    <div role="alert">
      <p>{message}</p>
      {error instanceof ApiError && error.status === 409 && reload && (
        <Button onClick={reload}>{pm.reload}</Button>
      )}
    </div>
  );
}
export function PlanningForm({
  id,
  kind,
  initial,
  month,
  today,
  submit,
  saved,
  cancel,
  reload,
}: {
  id: string;
  kind: Kind;
  initial: RecordValue | undefined;
  month: string;
  today: string;
  submit: (v: SavingsInput | ExpenseInput) => Promise<unknown>;
  saved: () => void;
  cancel: () => void;
  reload: (signal: AbortSignal) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? ''),
    [amount, setAmount] = useState(initial?.amount.replace('.', ',') ?? ''),
    [currency, setCurrency] = useState(initial?.currency ?? 'SEK'),
    [note, setNote] = useState(initial?.note ?? ''),
    [start, setStart] = useState(
      initial && 'startMonth' in initial ? initial.startMonth : month,
    ),
    [end, setEnd] = useState(
      initial && 'endMonth' in initial ? (initial.endMonth ?? '') : '',
    ),
    [date, setDate] = useState(
      initial && 'date' in initial ? initial.date : today,
    );
  const [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>(),
    [uncertain, setUncertain] = useState<SavingsInput | ExpenseInput>();
  const life = useRef(new AbortController()),
    form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    life.current = new AbortController();
    form.current?.querySelector('input')?.focus();
    return () => life.current.abort();
  }, []);
  async function act(action: (signal: AbortSignal) => Promise<void>) {
    if (pending) return;
    const signal = life.current.signal;
    setPending(true);
    setError(undefined);
    try {
      await action(signal);
    } catch (e) {
      if (!signal.aborted) {
        if (accessDenied(e)) window.dispatchEvent(new Event(accessChanged));
        setError(e);
      }
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }
  return (
    <section className={styles.card}>
      <h2>
        {initial ? pm.edit : kind === 'savings' ? pm.newSavings : pm.newExpense}
      </h2>
      <form
        ref={form}
        className={styles.form}
        onChange={() => setError(undefined)}
        onSubmit={(e) => {
          e.preventDefault();
          void act(async (signal) => {
            const parsed = (
              kind === 'savings' ? savingsInput : expenseInput
            ).safeParse({
              id,
              title,
              note,
              currency,
              amount: amount.trim().replace(',', '.'),
              ...(kind === 'savings'
                ? { startMonth: start, endMonth: end || null }
                : { date }),
            });
            if (!parsed.success) throw new ApiError(400, 'INVALID_INPUT');
            const request = uncertain ?? parsed.data;
            if (!initial) setUncertain(request);
            try {
              await submit(request);
              if (!signal.aborted) saved();
            } catch (e) {
              if (
                !signal.aborted &&
                e instanceof ApiError &&
                [400, 409].includes(e.status)
              )
                setUncertain(undefined);
              throw e;
            }
          });
        }}
      >
        <fieldset
          className={styles.formFields}
          disabled={pending || !!uncertain}
        >
          <Field
            label={pm.name}
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Field
            label={pm.amount}
            required
            inputMode="decimal"
            maxLength={20}
            hint={pm.amountHint}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Select
            label={pm.currency}
            value={currency}
            disabled={!!initial}
            {...(initial ? { hint: pm.currencyHint } : {})}
            onChange={(e) => setCurrency(e.target.value as typeof currency)}
          >
            {['SEK', 'EUR', 'USD'].map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
          {kind === 'savings' ? (
            <>
              <Field
                label={pm.start}
                type="month"
                required
                min="1900-01"
                max="2200-12"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
              <Field
                label={pm.end}
                type="month"
                min={start || '1900-01'}
                max="2200-12"
                hint={pm.endHint}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </>
          ) : (
            <Field
              label={pm.date}
              type="date"
              required
              min="1900-01-01"
              max="2200-12-31"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          )}
          <Textarea
            label={pm.note}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </fieldset>
        <div className={styles.actions}>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pm.save}
          </Button>
          <Button onClick={cancel}>{pm.close}</Button>
        </div>
        {pending && <p role="status">{pm.saving}</p>}
        {uncertain && !pending && <p>{pm.uncertain}</p>}
        <PlanningError error={error} reload={() => void act(reload)} />
      </form>
    </section>
  );
}
