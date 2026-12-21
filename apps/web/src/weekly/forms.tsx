import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  weeklyPlanInput,
  weeklyReviewPreview,
  type WeeklyPlan,
  type WeeklyPlanInput,
  type WeeklyView,
  type WeeklyContribution,
  type WeeklyContributionInput,
  type WeeklyReviewCreate,
  type WeeklyReview,
  type WeeklyReviewPreview,
} from '@kompass/contracts/weekly';
import type { Session } from '@kompass/contracts/accounts';
import { api, ApiError } from '../account/api';
import { styles } from '../planning/shared';
import { wm } from './messages';
import { SnapshotFacts } from './view';
import css from './styles.module.css';
// Preserve a focus choice made after this render was requested.
function focusAfterUpdate(action: () => void) {
  const previous = document.activeElement;
  requestAnimationFrame(() => {
    const current = document.activeElement;
    if (
      current === previous ||
      (current === document.body &&
        (!previous?.isConnected ||
          (previous instanceof HTMLButtonElement && previous.disabled)))
    )
      action();
  });
}
function useFormAction() {
  const [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const operation = useRef(new AbortController()),
    form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    operation.current = new AbortController();
    form.current
      ?.querySelector<HTMLElement>('input, textarea, select')
      ?.focus();
    return () => operation.current.abort();
  }, []);
  const act = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (pending) return;
    const signal = operation.current.signal;
    setPending(true);
    setError(undefined);
    try {
      await action(signal);
    } catch (error) {
      if (!signal.aborted) setError(error);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  };
  return { form, pending, error, act, clearError: () => setError(undefined) };
}
function FormError({ error, reload }: { error: unknown; reload?: () => void }) {
  if (error === undefined) return null;
  const message =
    error instanceof ApiError
      ? error.code === 'PREVIEW_CHANGED'
        ? wm.changed
        : error.code === 'RANGE_TOO_LARGE'
          ? wm.tooLarge
          : error.code === 'INVALID_INPUT'
            ? wm.invalid
            : error.status === 409
              ? wm.conflict
              : wm.failed
      : wm.failed;
  return (
    <div role="alert">
      <p>{message}</p>
      {error instanceof ApiError && error.status === 409 && reload && (
        <Button onClick={reload}>{wm.reload}</Button>
      )}
    </div>
  );
}
function Choice({
  label,
  value,
  options,
  historical,
  change,
}: {
  label: string;
  value: string | null;
  options: { id: string; title: string }[];
  historical?: string | undefined;
  change: (value: string | null) => void;
}) {
  const missing = !!value && !options.some((option) => option.id === value);
  const invalid = missing && historical === undefined;
  return (
    <Select
      label={label}
      value={value ?? ''}
      onChange={(event) => change(event.target.value || null)}
      aria-invalid={invalid || undefined}
      {...(invalid ? { hint: wm.unavailable } : {})}
      ref={(element) =>
        element?.setCustomValidity(invalid ? wm.unavailable : '')
      }
    >
      <option value="">{wm.noLink}</option>
      {missing && (
        <option value={value!}>
          {historical === undefined
            ? wm.unavailable
            : wm.historical(historical)}
        </option>
      )}
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.title}
        </option>
      ))}
    </Select>
  );
}
export function PlanForm({
  initial,
  data,
  cancel,
  submit,
  saved,
  reload,
}: {
  initial: WeeklyPlan | null;
  data: WeeklyView;
  cancel: () => void;
  submit: (input: WeeklyPlanInput) => Promise<WeeklyPlan>;
  saved: () => void;
  reload: (signal: AbortSignal) => Promise<void>;
}) {
  const action = useFormAction(),
    addButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<WeeklyPlanInput>(() => ({
    expectedVersion: initial?.version ?? 0,
    reflection: initial?.reflection ?? '',
    focus: initial?.focus ?? '',
    recovery: initial?.recovery ?? '',
    priorities: initial?.priorities.map((priority) => ({ ...priority })) ?? [],
  }));
  const update = (
    id: string,
    value: Partial<WeeklyPlanInput['priorities'][number]>,
  ) =>
    setDraft((old) => ({
      ...old,
      priorities: old.priorities.map((priority) =>
        priority.id === id ? { ...priority, ...value } : priority,
      ),
    }));
  const move = (id: string, by: number, button: HTMLButtonElement) => {
    setDraft((old) => {
      const priorities = [...old.priorities],
        index = priorities.findIndex((priority) => priority.id === id);
      if (index + by < 0 || index + by >= priorities.length) return old;
      [priorities[index], priorities[index + by]] = [
        priorities[index + by]!,
        priorities[index]!,
      ];
      return { ...old, priorities };
    });
    focusAfterUpdate(() => {
      if (!button.disabled) button.focus();
      else document.getElementById('weekly-priority-' + id)?.focus();
    });
  };
  return (
    <section className={styles.card}>
      <h2>{initial ? wm.edit : wm.create}</h2>
      <form
        ref={action.form}
        className={styles.form}
        onChange={action.clearError}
        onSubmit={(event) => {
          event.preventDefault();
          void action.act(async (signal) => {
            await submit(weeklyPlanInput.parse(draft));
            if (!signal.aborted) saved();
          });
        }}
      >
        <fieldset disabled={action.pending} className={styles.formFields}>
          <Textarea
            label={wm.reflection}
            maxLength={4000}
            value={draft.reflection}
            onChange={(event) =>
              setDraft({ ...draft, reflection: event.target.value })
            }
          />
          <Textarea
            label={wm.focus}
            maxLength={4000}
            value={draft.focus}
            onChange={(event) =>
              setDraft({ ...draft, focus: event.target.value })
            }
          />
          <Textarea
            label={wm.recovery}
            maxLength={4000}
            value={draft.recovery}
            onChange={(event) =>
              setDraft({ ...draft, recovery: event.target.value })
            }
          />
          <p>{wm.optional}</p>
          {draft.priorities.map((priority, index) => {
            const original = initial?.priorities.find(
              (saved) => saved.id === priority.id,
            );
            return (
              <fieldset key={priority.id} className={css.priority}>
                <legend>{wm.priority(index + 1)}</legend>
                <Field
                  id={'weekly-priority-' + priority.id}
                  label={wm.heading}
                  required
                  maxLength={80}
                  value={priority.title}
                  onChange={(event) =>
                    update(priority.id, { title: event.target.value })
                  }
                />
                <Textarea
                  label={wm.why}
                  maxLength={4000}
                  value={priority.why}
                  onChange={(event) =>
                    update(priority.id, { why: event.target.value })
                  }
                />
                <details className={css.details}>
                  <summary>{wm.links}</summary>
                  <div className={css.stack}>
                    {(
                      [
                        ['areaId', 'area', 'areaTitle', wm.area],
                        ['roleId', 'role', 'roleTitle', wm.role],
                        ['valueId', 'value', 'valueTitle', wm.value],
                      ] as const
                    ).map(([field, kind, title, label]) => (
                      <Choice
                        key={field}
                        label={label}
                        value={priority[field]}
                        options={data.compassChoices.filter(
                          (item) => item.kind === kind && !item.archived,
                        )}
                        historical={
                          original?.[field] === priority[field] &&
                          priority[field]
                            ? (original?.[title] ?? wm.links)
                            : undefined
                        }
                        change={(value) =>
                          update(priority.id, { [field]: value })
                        }
                      />
                    ))}
                    <Choice
                      label={wm.goal}
                      value={priority.goalId}
                      options={data.goals.filter((goal) => !goal.archived)}
                      historical={
                        original?.goalId === priority.goalId && priority.goalId
                          ? (original?.goalTitle ?? wm.links)
                          : undefined
                      }
                      change={(goalId) => update(priority.id, { goalId })}
                    />
                  </div>
                </details>
                <div className={styles.actions}>
                  <Button
                    disabled={index === 0}
                    onClick={(event) =>
                      move(priority.id, -1, event.currentTarget)
                    }
                  >
                    {wm.up}
                  </Button>
                  <Button
                    disabled={index === draft.priorities.length - 1}
                    onClick={(event) =>
                      move(priority.id, 1, event.currentTarget)
                    }
                  >
                    {wm.down}
                  </Button>
                  <Button
                    onClick={() => {
                      setDraft({
                        ...draft,
                        priorities: draft.priorities.filter(
                          (item) => item.id !== priority.id,
                        ),
                      });
                      focusAfterUpdate(() => addButton.current?.focus());
                    }}
                  >
                    {wm.remove}
                  </Button>
                </div>
              </fieldset>
            );
          })}
          <Button
            ref={addButton}
            disabled={draft.priorities.length >= 7}
            onClick={() => {
              const id = crypto.randomUUID();
              setDraft({
                ...draft,
                priorities: [
                  ...draft.priorities,
                  {
                    id,
                    title: '',
                    why: '',
                    areaId: null,
                    roleId: null,
                    valueId: null,
                    goalId: null,
                  },
                ],
              });
              focusAfterUpdate(() =>
                document.getElementById('weekly-priority-' + id)?.focus(),
              );
            }}
          >
            {wm.add}
          </Button>
        </fieldset>
        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={action.pending}
            aria-busy={action.pending}
          >
            {wm.save}
          </Button>
          <Button onClick={cancel}>{wm.cancel}</Button>
        </div>
        {action.pending && <p role="status">{wm.pending}</p>}
        <FormError
          error={action.error}
          reload={() => void action.act(reload)}
        />
      </form>
    </section>
  );
}
export function ContributionForm({
  initial,
  cancel,
  submit,
  saved,
  reload,
}: {
  initial: WeeklyContribution | null;
  cancel: () => void;
  submit: (input: WeeklyContributionInput) => Promise<WeeklyContribution>;
  saved: () => void;
  reload: (signal: AbortSignal) => Promise<void>;
}) {
  const action = useFormAction();
  return (
    <section className={styles.card}>
      <h2>{initial ? wm.editContribution : wm.writeContribution}</h2>
      <form
        ref={action.form}
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void action.act(async (signal) => {
            await submit({
              body: String(data.get('body') ?? ''),
              expectedVersion: initial?.version ?? 0,
            });
            if (!signal.aborted) saved();
          });
        }}
      >
        <fieldset disabled={action.pending} className={styles.formFields}>
          <Textarea
            name="body"
            label={wm.contribution}
            maxLength={4000}
            defaultValue={initial?.body ?? ''}
          />
        </fieldset>
        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={action.pending}
            aria-busy={action.pending}
          >
            {wm.saveContribution}
          </Button>
          <Button onClick={cancel}>{wm.cancel}</Button>
        </div>
        {action.pending && <p role="status">{wm.pending}</p>}
        <FormError
          error={action.error}
          reload={() => void action.act(reload)}
        />
      </form>
    </section>
  );
}
export function ReviewForm({
  workspace,
  week,
  caption,
  session,
  cancel,
  submit,
  saved,
}: {
  workspace: string;
  week: string;
  caption: string;
  session: Session;
  cancel: () => void;
  submit: (input: WeeklyReviewCreate) => Promise<WeeklyReview>;
  saved: () => void;
}) {
  const action = useFormAction(),
    requestId = useRef(crypto.randomUUID()),
    heading = useRef<HTMLHeadingElement>(null);
  const [notes, setNotes] = useState({ conclusion: '', nextSteps: '' });
  const [preview, setPreview] = useState<WeeklyReviewPreview>();
  useEffect(() => {
    if (preview) heading.current?.focus();
  }, [preview]);
  return (
    <section className={styles.card}>
      <h2>{wm.review}</h2>
      <p>{caption}</p>
      <form
        ref={action.form}
        className={styles.form}
        onChange={() => {
          requestId.current = crypto.randomUUID();
          setPreview(undefined);
          action.clearError();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          void action.act(async (signal) => {
            const result = await api(
              '/api/workspaces/' +
                workspace +
                '/weekly/' +
                week +
                '/review-preview',
              weeklyReviewPreview,
              { method: 'POST', csrf: session.csrfToken, body: notes },
              signal,
            );
            if (!signal.aborted) setPreview(result);
          });
        }}
      >
        <fieldset disabled={action.pending} className={styles.formFields}>
          <Textarea
            label={wm.conclusion}
            value={notes.conclusion}
            maxLength={4000}
            onChange={(event) =>
              setNotes({ ...notes, conclusion: event.target.value })
            }
          />
          <Textarea
            label={wm.nextSteps}
            value={notes.nextSteps}
            maxLength={4000}
            onChange={(event) =>
              setNotes({ ...notes, nextSteps: event.target.value })
            }
          />
        </fieldset>
        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={action.pending}
            aria-busy={action.pending}
          >
            {wm.preview}
          </Button>
          <Button onClick={cancel}>{wm.cancel}</Button>
        </div>
        {action.pending && <p role="status">{wm.pending}</p>}
        <FormError error={action.error} />
        {preview && (
          <section className={css.snapshot}>
            <h3 ref={heading} tabIndex={-1}>
              {wm.previewTitle}
            </h3>
            <p>{caption}</p>
            <p>{wm.previewHint}</p>
            <SnapshotFacts snapshot={preview.snapshot} />
            <Button
              disabled={action.pending}
              aria-busy={action.pending}
              onClick={() =>
                void action.act(async (signal) => {
                  await submit({
                    ...notes,
                    expectedContext: preview.expectedContext,
                    requestId: requestId.current,
                  });
                  if (!signal.aborted) saved();
                })
              }
            >
              {wm.confirm}
            </Button>
          </section>
        )}
      </form>
    </section>
  );
}
