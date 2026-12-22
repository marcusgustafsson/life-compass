import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Textarea } from '@kompass/design-system';
import { goalSchema, type GoalInput } from '@kompass/contracts/annual';
import { goalView } from '@kompass/contracts/goal-history';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { SaveForm, ReadError } from './shared';
import { x } from './exercise-messages';
import { c } from './conversation-messages';
import css from './exercise.module.css';

export function ConversationGoal({
  id,
  session,
  mission,
  priority,
  first,
}: {
  id: string;
  session: Session;
  mission: string;
  priority: string;
  first: string;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(priority);
  const [saved, setSaved] = useState(false);
  const url = '/api/workspaces/' + id + '/goals';
  const queryKey = ['goals', session.user!.id, id];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => api(url + '/view', goalView, undefined, signal),
    enabled: open && !saved,
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  });
  const link = <Link to={'/workspaces/' + id + '/goals'}>{x.goals}</Link>;
  if (saved)
    return (
      <div className={css.panel}>
        <p role="status">{c.done}</p>
        {link}
      </div>
    );
  if (!open) return <Button onClick={() => setOpen(true)}>{c.goal}</Button>;
  const cancel = (
    <Button
      onClick={() => {
        setOpen(false);
        setTitle(priority);
      }}
    >
      {x.cancel}
    </Button>
  );
  if (query.error)
    return (
      <>
        <ReadError
          error={query.error}
          retry={() => query.refetch().then(() => undefined)}
        />
        {cancel}
      </>
    );
  if (!query.data) return <Loading />;
  const exists = query.data.goals.some(
    (g) =>
      !g.archived &&
      g.title.toLocaleLowerCase('sv-SE') ===
        title.trim().toLocaleLowerCase('sv-SE'),
  );
  return (
    <section className={css.panel}>
      <h2>{c.preview}</h2>
      <p>{c.explain}</p>
      <SaveForm
        label={c.save}
        disabled={exists || !title.trim() || query.isFetching}
        secondary={cancel}
        action={async (form) => {
          const goal: GoalInput = {
            type: 'qualitative',
            title: title.trim(),
            motivation: String(form.get('why')),
            description: String(form.get('action')),
            progressNote: '',
            areaId: null,
            status: 'planned',
            baseline: null,
            current: null,
            target: null,
            unit: '',
          };
          await api(url, goalSchema, {
            method: 'POST',
            csrf: session.csrfToken,
            body: goal,
          });
          setSaved(true);
          void client.invalidateQueries({ queryKey });
        }}
      >
        <Field
          label={c.goalTitle}
          required
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {exists && (
          <p role="alert">
            {c.exists} {link}
          </p>
        )}
        <Textarea
          label={c.motivation}
          rows={2}
          name="why"
          maxLength={4000}
          defaultValue={mission}
        />
        <Textarea
          label={c.action}
          rows={2}
          name="action"
          maxLength={4000}
          defaultValue={first}
        />
      </SaveForm>
    </section>
  );
}
