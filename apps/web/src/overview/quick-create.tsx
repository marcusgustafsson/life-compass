import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import { eventSchema } from '@kompass/contracts/calendar';
import {
  weeklyView,
  weeklyPlanInput,
  weeklyPlanSchema,
} from '@kompass/contracts/weekly';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import { selectorLabel } from '../workspace-navigation';
import { EventForm } from '../calendar/forms';
import { dateLabel } from '../calendar/dates';
import { ReadError, SaveForm } from '../planning/shared';
import { em } from '../everyday/messages';
import { b } from './board-messages';
import css from './week-board.module.css';

export type QuickAction = 'priority' | 'event' | 'dinner' | 'grocery';
type Props = {
  action: QuickAction;
  session: Session;
  week: string;
  workspaces: WorkspaceSummary[];
  close: () => void;
  saved: (name: string) => void;
  food: (id: string, action: 'dinner' | 'grocery') => void;
};

export function DestinationPicker({
  workspaces,
  choose,
}: {
  workspaces: WorkspaceSummary[];
  choose: (id: string) => void;
}) {
  const picker = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    picker.current?.focus();
  }, []);
  return (
    <Select
      label={b.destination}
      ref={picker}
      value=""
      onChange={(e) => choose(e.target.value)}
    >
      <option value="" disabled>
        {b.choose}
      </option>
      {workspaces.map((w) => (
        <option key={w.id} value={w.id}>
          {selectorLabel(w, workspaces)} ·{' '}
          {w.kind === 'personal' ? b.onlyMe : b.everyone}
        </option>
      ))}
    </Select>
  );
}

export function QuickCreate(props: Props) {
  const { action, workspaces, food, close } = props;
  const [chosen, choose] = useState(
    workspaces.length === 1 ? workspaces[0]!.id : '',
  );
  const target = workspaces.find((w) => w.id === chosen);
  useEffect(() => {
    if (target && (action === 'dinner' || action === 'grocery'))
      food(target.id, action);
  }, [target, action, food]);
  return (
    <section className={css.quick} aria-label={b[action]}>
      <div className={css.row}>
        <h2>{b[action]}</h2>
        <Button onClick={close}>
          {target && action === 'event' ? b.closeEditor : em.cancel}
        </Button>
      </div>
      {!target ? (
        <DestinationPicker workspaces={workspaces} choose={choose} />
      ) : (
        <>
          <p>
            <strong>{selectorLabel(target, workspaces)}</strong> ·{' '}
            {target.kind === 'personal' ? b.onlyMe : b.everyone}
          </p>
          {(action === 'event' || action === 'priority') && (
            <Entry {...props} key={target.id} action={action} id={target.id} />
          )}
        </>
      )}
    </section>
  );
}

function Entry({
  session,
  week,
  action,
  id,
  close,
  saved,
}: Props & { id: string; action: 'event' | 'priority' }) {
  const root = '/api/workspaces/' + id;
  const url = root + '/weekly/' + week;
  const [title, setTitle] = useState('');
  const [priorityId] = useState(() => crypto.randomUUID());
  const data = useQuery({
    queryKey: ['overview-editor', session.user!.id, id, week, action],
    queryFn: async ({ signal }) => {
      const { plan, schedule } = await api(url, weeklyView, undefined, signal);
      return action === 'event' ? { schedule } : { plan };
    },
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    if (accessDenied(data.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [data.error]);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const currentPriority = data.data?.plan?.priorities.find(
    (p) => p.id === priorityId,
  );
  useEffect(() => {
    // A previous response may have been lost. Only acknowledge the exact submitted text.
    if (
      !data.error &&
      currentPriority &&
      currentPriority.title === title.trim()
    )
      saved(b.prioritySaved);
  }, [currentPriority, data.error, title, saved]);
  const reload = async () => {
    await data.refetch();
  };
  async function save(body: object) {
    const request = new AbortController();
    controller.current = request;
    const command = { method: 'POST' as const, body, csrf: session.csrfToken };
    const result =
      action === 'event'
        ? await api(
            root + '/calendar/events',
            eventSchema,
            command,
            request.signal,
          )
        : await api(url, weeklyPlanSchema, command, request.signal);
    if (!request.signal.aborted && result.workspaceId === id)
      saved(action === 'event' ? b.eventSaved : b.prioritySaved);
  }
  if (data.error)
    return <ReadError error={data.error} retry={() => void reload()} />;
  if (!data.data || data.isFetching) return <Loading />;
  const { schedule, plan } = data.data;
  if (schedule)
    return (
      <EventForm
        data={schedule}
        event={null}
        date={schedule.asOf}
        cancel={close}
        reload={reload}
        save={save}
      />
    );
  const priorities = plan?.priorities ?? [];

  return (
    <>
      <p>{b.weekStarting(dateLabel(week))}</p>
      {priorities.length > 0 && (
        <ol>
          {priorities.map((p) => (
            <li key={p.id}>{p.title}</li>
          ))}
        </ol>
      )}
      {currentPriority || priorities.length >= 7 ? (
        <>
          <p role="status">{currentPriority ? b.savedEarlier : b.fullWeek}</p>
          {title && (
            <Field
              readOnly
              label={b.priorityTitle}
              value={title}
              hint={b.unsavedTitle}
            />
          )}
          <div className={css.row}>
            <Button onClick={() => void reload()}>{b.refreshPriorities}</Button>
            <Link to={'/workspaces/' + id + '/week/' + week}>
              {b.manageWeek}
            </Link>
          </div>
        </>
      ) : (
        <SaveForm
          key={data.dataUpdatedAt}
          label={b.savePriority}
          reload={reload}
          action={() =>
            save(
              weeklyPlanInput.parse({
                expectedVersion: plan?.version ?? 0,
                reflection: plan?.reflection ?? '',
                focus: plan?.focus ?? '',
                recovery: plan?.recovery ?? '',
                priorities: [
                  ...priorities,
                  {
                    id: priorityId,
                    title,
                    why: '',
                    areaId: null,
                    valueId: null,
                    roleId: null,
                    goalId: null,
                  },
                ],
              }),
            )
          }
        >
          <Field
            autoFocus
            required
            label={b.priorityTitle}
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </SaveForm>
      )}
    </>
  );
}
