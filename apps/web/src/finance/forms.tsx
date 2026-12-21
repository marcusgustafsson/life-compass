import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  accountInput,
  snapshotInput,
  snapshotPreview,
  type AccountInput,
  type FinanceAccount,
  type SnapshotInput,
  type SnapshotCreate,
} from '@kompass/contracts/finance';
import { ApiError } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { styles } from '../planning/shared';
import { SnapshotFacts } from './view';
import { fm } from './messages';
import css from './styles.module.css';
export function FinanceError({
  error,
  reload,
}: {
  error: unknown;
  reload?: () => void;
}) {
  if (error === undefined) return null;
  const message =
    error instanceof ApiError
      ? error.code === 'PREVIEW_CHANGED'
        ? fm.previewChanged
        : error.code === 'RANGE_TOO_LARGE'
          ? fm.limit
          : error.status === 409
            ? fm.conflict
            : error.status === 400
              ? fm.invalid
              : fm.failed
      : fm.failed;
  return (
    <div role="alert">
      <p>{message}</p>
      {error instanceof ApiError && error.status === 409 && reload && (
        <Button onClick={reload}>{fm.reload}</Button>
      )}
    </div>
  );
}
function useFormAction() {
  const [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const form = useRef<HTMLFormElement>(null),
    life = useRef(new AbortController());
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
  return { form, pending, error, act, clearError: () => setError(undefined) };
}
export function AccountForm({
  id,
  initial,
  submit,
  saved,
  cancel,
  reload,
}: {
  id: string;
  initial: FinanceAccount | undefined;
  submit: (value: AccountInput) => Promise<unknown>;
  saved: () => void;
  cancel: () => void;
  reload: (signal: AbortSignal) => Promise<void>;
}) {
  const action = useFormAction();
  const [title, setTitle] = useState(initial?.title ?? ''),
    [kind, setKind] = useState<AccountInput['kind']>(initial?.kind ?? 'asset'),
    [currency, setCurrency] = useState<AccountInput['currency']>(
      initial?.currency ?? 'SEK',
    ),
    [amount, setAmount] = useState(initial?.amount.replace('.', ',') ?? ''),
    [note, setNote] = useState(initial?.note ?? '');
  return (
    <section className={styles.card}>
      <h2>{initial ? fm.edit : fm.newAccount}</h2>
      <form
        ref={action.form}
        className={styles.form}
        onChange={action.clearError}
        onSubmit={(event) => {
          event.preventDefault();
          void action.act(async (signal) => {
            const parsed = accountInput.safeParse({
              id,
              title,
              kind,
              currency,
              amount: amount.trim().replace(',', '.'),
              note,
            });
            if (!parsed.success) throw new ApiError(400, 'INVALID_INPUT');
            await submit(parsed.data);
            if (!signal.aborted) saved();
          });
        }}
      >
        <fieldset disabled={action.pending} className={styles.formFields}>
          <Field
            label={fm.name}
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Select
            label={fm.kind}
            value={kind}
            onChange={(e) => setKind(e.target.value as AccountInput['kind'])}
          >
            <option value="asset">{fm.asset}</option>
            <option value="liability">{fm.liability}</option>
          </Select>
          <Field
            label={fm.amount}
            required
            inputMode="decimal"
            maxLength={20}
            hint={fm.amountHint}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Select
            label={fm.currency}
            value={currency}
            disabled={!!initial}
            {...(initial ? { hint: fm.currencyHint } : {})}
            onChange={(e) =>
              setCurrency(e.target.value as AccountInput['currency'])
            }
          >
            {['SEK', 'EUR', 'USD'].map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
          <Textarea
            label={fm.note}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </fieldset>
        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={action.pending}
            aria-busy={action.pending}
          >
            {fm.save}
          </Button>
          <Button onClick={cancel}>{fm.close}</Button>
        </div>
        {action.pending && <p role="status">{fm.saving}</p>}
        <FinanceError
          error={action.error}
          reload={() => void action.act(reload)}
        />
      </form>
    </section>
  );
}
export function SnapshotForm({
  asOf,
  preview,
  submit,
  saved,
  cancel,
}: {
  asOf: string;
  preview: (
    value: SnapshotInput,
    signal: AbortSignal,
  ) => Promise<z.infer<typeof snapshotPreview>>;
  submit: (value: SnapshotCreate) => Promise<unknown>;
  saved: () => void;
  cancel: () => void;
}) {
  const action = useFormAction(),
    requestId = useRef(crypto.randomUUID()),
    heading = useRef<HTMLHeadingElement>(null),
    focusRevision = useRef(0);
  const [date, setDate] = useState(asOf),
    [note, setNote] = useState(''),
    [prepared, setPrepared] = useState<z.infer<typeof snapshotPreview>>(),
    [uncertain, setUncertain] = useState<SnapshotCreate>();
  useEffect(() => {
    const changed = () => {
      focusRevision.current++;
    };
    document.addEventListener('focusin', changed);
    return () => {
      changed();
      document.removeEventListener('focusin', changed);
    };
  }, []);
  return (
    <section className={styles.card}>
      <h2>{fm.newSnapshot}</h2>
      <form
        ref={action.form}
        className={styles.form}
        onChange={() => {
          requestId.current = crypto.randomUUID();
          setPrepared(undefined);
          action.clearError();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (uncertain) return;
          void action.act(async (signal) => {
            const parsed = snapshotInput.safeParse({ asOf: date, note });
            if (!parsed.success) throw new ApiError(400, 'INVALID_INPUT');
            const revision = focusRevision.current;
            const result = await preview(parsed.data, signal);
            if (!signal.aborted) {
              setPrepared(result);
              requestAnimationFrame(() => {
                if (!signal.aborted && focusRevision.current === revision)
                  heading.current?.focus();
              });
            }
          });
        }}
      >
        <fieldset
          disabled={action.pending || !!uncertain}
          className={styles.formFields}
        >
          <Field
            type="date"
            label={fm.asOf}
            required
            min="1900-01-01"
            max={asOf < '2200-12-31' ? asOf : '2200-12-31'}
            value={date}
            hint={fm.asOfHint}
            onChange={(e) => setDate(e.target.value)}
          />
          <Textarea
            label={fm.snapshotNote}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </fieldset>
        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={action.pending || !!uncertain}
            aria-busy={action.pending}
          >
            {fm.preview}
          </Button>
          <Button onClick={cancel}>{fm.close}</Button>
        </div>
        {action.pending && <p role="status">{fm.saving}</p>}
        <FinanceError error={action.error} />
        {uncertain && !action.pending && <p>{fm.uncertainCapture}</p>}
        {prepared && (
          <section className={css.preview}>
            <h3 ref={heading} tabIndex={-1}>
              {fm.previewTitle}
            </h3>
            <p>{fm.previewHint}</p>
            <SnapshotFacts value={prepared.snapshot} />
            <Button
              disabled={action.pending}
              aria-busy={action.pending}
              onClick={() =>
                void action.act(async (signal) => {
                  const request = uncertain ?? {
                    asOf: date,
                    note,
                    requestId: requestId.current,
                    expectedContext: prepared.expectedContext,
                  };
                  setUncertain(request);
                  try {
                    await submit(request);
                    if (!signal.aborted) saved();
                  } catch (error) {
                    if (
                      !signal.aborted &&
                      error instanceof ApiError &&
                      [400, 409].includes(error.status)
                    )
                      setUncertain(undefined);
                    throw error;
                  }
                })
              }
            >
              {fm.confirm}
            </Button>
          </section>
        )}
      </form>
    </section>
  );
}
