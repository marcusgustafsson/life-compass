import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select } from '@kompass/design-system';
import {
  reminderInput,
  type Reminder,
  type ReminderInput,
} from '@kompass/contracts/reminders';
import { normalizeWeek } from '@kompass/contracts/weekly';
import { ApiError } from '../account/api';
import { styles } from '../planning/shared';
import { addDays } from '../calendar/dates';
import { nm } from './messages';
export function ReminderError({
  error,
  reload,
}: {
  error: unknown;
  reload?: () => void;
}) {
  if (error === undefined) return null;
  const message =
    error instanceof ApiError
      ? error.code === 'AMBIGUOUS_LOCAL_TIME'
        ? nm.ambiguous
        : error.code === 'INVALID_LOCAL_TIME'
          ? nm.gap
          : error.code === 'INVALID_INPUT'
            ? nm.invalid
            : error.code === 'RANGE_TOO_LARGE'
              ? nm.limit
              : error.status === 409
                ? nm.conflict
                : nm.failed
      : nm.failed;
  return (
    <div role="alert">
      <p>{message}</p>
      {error instanceof ApiError && error.status === 409 && reload && (
        <Button onClick={reload}>{nm.reload}</Button>
      )}
    </div>
  );
}
export function ReminderForm({
  id,
  initial,
  timeZone,
  localNow,
  submit,
  saved,
  cancel,
  reload,
}: {
  id: string;
  initial: Reminder | undefined;
  timeZone: string;
  localNow: string;
  submit: (value: ReminderInput) => Promise<unknown>;
  saved: () => void;
  cancel: () => void;
  reload: (signal: AbortSignal) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? ''),
    [localStart, setLocalStart] = useState(
      initial?.localStart ?? addDays(localNow.slice(0, 10), 1) + 'T09:00',
    ),
    [choice, setChoice] = useState<ReminderInput['disambiguation']>(
      initial?.disambiguation ?? 'reject',
    ),
    [week, setWeek] = useState(initial?.weekStart ?? ''),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const [sourceZone] = useState(initial?.timeZone ?? timeZone);
  const [sourceNow] = useState(localNow);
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
      if (!signal.aborted) setError(e);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }
  return (
    <section className={styles.card}>
      <h2>{initial ? nm.edit : nm.create}</h2>
      <form
        ref={form}
        className={styles.form}
        onChange={() => setError(undefined)}
        onSubmit={(event) => {
          event.preventDefault();
          void act(async (signal) => {
            const parsed = reminderInput.safeParse({
              id,
              title,
              localStart,
              timeZone: sourceZone,
              disambiguation: choice,
              weekStart: week ? normalizeWeek(week) : null,
            });
            if (!parsed.success) throw new ApiError(400, 'INVALID_INPUT');
            await submit(parsed.data);
            if (!signal.aborted) saved();
          });
        }}
      >
        <fieldset disabled={pending} className={styles.formFields}>
          <Field
            label={nm.titleField}
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Field
            label={nm.date}
            type="datetime-local"
            required
            value={localStart}
            min={
              initial
                ? undefined
                : addDays(sourceNow.slice(0, 10), -1) + 'T00:00'
            }
            max={
              initial
                ? '2200-12-31T23:59'
                : addDays(sourceNow.slice(0, 10), 366) + 'T23:59'
            }
            hint={nm.zone(sourceZone)}
            onChange={(e) => setLocalStart(e.target.value)}
          />
          <p>{nm.timingHint}</p>
          <Select
            label={nm.ambiguity}
            value={choice}
            onChange={(e) =>
              setChoice(e.target.value as ReminderInput['disambiguation'])
            }
          >
            <option value="reject">{nm.reject}</option>
            <option value="earlier">{nm.earlier}</option>
            <option value="later">{nm.later}</option>
          </Select>
          <Field
            label={nm.week}
            type="date"
            min="1900-01-01"
            max="2200-12-28"
            hint={nm.weekHint}
            value={week}
            onChange={(e) => setWeek(e.target.value)}
          />
        </fieldset>
        <div className={styles.actions}>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {nm.save}
          </Button>
          <Button onClick={cancel}>{nm.close}</Button>
        </div>
        {pending && <p role="status">{nm.saving}</p>}
        <ReminderError error={error} reload={() => void act(reload)} />
      </form>
    </section>
  );
}
