import { useEffect, useRef, useState } from 'react';
import { Button, Field, Textarea } from '@kompass/design-system';
import {
  savedScenarioInput,
  savedScenarioDTO,
  type CapitalAssumptions,
  type SavedScenario,
  type SavedScenarioInput,
} from '@kompass/contracts/capital-scenarios';
import { api, ApiError } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { sm } from './messages';
import css from './styles.module.css';
export const scenarioRoot = (id: string) =>
  '/api/workspaces/' + id + '/finance/scenarios';
export function ScenarioError({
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
        ? sm.limit
        : error.status === 409
          ? sm.conflict
          : error.status === 400
            ? sm.invalid
            : sm.failed
      : sm.failed;
  return (
    <div role="alert">
      <p>{message}</p>
      {error instanceof ApiError && error.status === 409 && reload && (
        <Button onClick={reload}>{sm.reload}</Button>
      )}
    </div>
  );
}
export function SaveScenarioForm({
  workspace,
  csrf,
  assumptions,
  initial,
  copyTitle,
  copyNote,
  done,
  cancel,
  reload,
}: {
  workspace: string;
  csrf: string;
  assumptions: CapitalAssumptions;
  initial: SavedScenario | undefined;
  copyTitle: string;
  copyNote: string;
  done: (row: SavedScenario, focus: boolean) => void;
  cancel: () => void;
  reload: (row: SavedScenario, focus: boolean) => void;
}) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID()),
    [title, setTitle] = useState(initial?.title ?? copyTitle),
    [note, setNote] = useState(initial?.note ?? copyNote),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>(),
    [uncertain, setUncertain] = useState<SavedScenarioInput>();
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
  const shouldFocus = () =>
    !!form.current?.contains(document.activeElement) ||
    document.activeElement === document.body;
  return (
    <section className={css.card} aria-label={sm.saveTitle}>
      <h2>{initial ? sm.update : sm.saveTitle}</h2>
      <p>{sm.saveHint}</p>
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          void act(async (signal) => {
            const parsed = savedScenarioInput.safeParse({
              id,
              title,
              note,
              assumptions,
              modelVersion: 1,
            });
            if (!parsed.success) throw new ApiError(400, 'INVALID_INPUT');
            const request = uncertain ?? parsed.data;
            if (!initial) setUncertain(request);
            try {
              const row = await api(
                scenarioRoot(workspace) + (initial ? '/' + id + '/edit' : ''),
                savedScenarioDTO,
                {
                  method: 'POST',
                  csrf,
                  body: initial
                    ? {
                        ...request,
                        expectedVersion: initial.version,
                        archived: initial.archived,
                      }
                    : request,
                },
                signal,
              );
              if (!signal.aborted) done(row, shouldFocus());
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
        <fieldset className={css.saveFields} disabled={pending || !!uncertain}>
          <Field
            label={sm.name}
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            label={sm.noteLabel}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </fieldset>
        <div className={css.actions}>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {sm.save}
          </Button>
          <Button onClick={cancel}>{sm.cancelSave}</Button>
        </div>
        {pending && <p role="status">{sm.saving}</p>}
        {uncertain && !pending && <p>{sm.uncertain}</p>}
        <ScenarioError
          error={error}
          {...(initial
            ? {
                reload: () =>
                  void act(async (signal) => {
                    const row = await api(
                      scenarioRoot(workspace) + '/' + id,
                      savedScenarioDTO,
                      undefined,
                      signal,
                    );
                    if (!signal.aborted) reload(row, shouldFocus());
                  }),
              }
            : {})}
        />
      </form>
    </section>
  );
}
