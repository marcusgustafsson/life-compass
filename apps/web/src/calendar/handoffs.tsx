import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { Handoff, HandoffInput } from '@kompass/contracts/calendar';
import {
  handoffSchedule,
  handoffWeek,
  type HandoffWeek,
  type HandoffSchedule,
} from '@kompass/contracts/handoffs';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { ReadError, SaveForm, styles } from '../planning/shared';
import { addDays, dateLabel } from './dates';
import { weekNumber } from './week';
import { HandoffTable, weekTitle, datesOf, kinds } from './handoff-table';
import { rides as m } from './handoff-messages';
import css from './handoffs.module.css';

type Member = HandoffSchedule['members'][number];
type Editor = { current: HandoffWeek; previous: HandoffWeek | undefined };
const strip = ({ date, kind, assigneeId, time }: Handoff): HandoffInput => ({
  date,
  kind,
  assigneeId,
  time,
});
function WeekEditor({
  draft,
  members,
  zone,
  close,
  save,
  reload,
}: {
  draft: Editor;
  members: Member[];
  zone: string;
  close: () => void;
  save: (slots: HandoffInput[]) => Promise<void>;
  reload: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { current, previous } = draft;
  const [slots, setSlots] = useState(() => current.slots.map(strip));
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const missing = (id: string | null) =>
    !!id && !members.some((p) => p.id === id);
  const find = (date: string, kind: Handoff['kind']) =>
    slots.find((s) => s.date === date && s.kind === kind);
  const available =
    previous?.slots.filter(
      (s) => !missing(s.assigneeId) && !find(addDays(s.date, 7), s.kind),
    ) ?? [];
  const invalid = slots.some((s) => missing(s.assigneeId));
  const update = (
    date: string,
    kind: Handoff['kind'],
    choice: string,
    time: string | null,
  ) => {
    const next = slots.filter((s) => s.date !== date || s.kind !== kind);
    if (choice)
      next.push({
        date,
        kind,
        assigneeId: choice === 'off' ? null : choice,
        time: choice === 'off' ? null : time,
      });
    setSlots(next);
  };
  return (
    <dialog
      ref={dialog}
      className={css.dialog}
      aria-label={weekTitle(current.week)}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2>{weekTitle(current.week)}</h2>
      <p className={styles.meta}>{m.audience(zone)}</p>
      <SaveForm
        label={m.save}
        disabled={invalid}
        reload={reload}
        action={async () => {
          setBusy(true);
          try {
            await save(slots);
          } finally {
            setBusy(false);
          }
        }}
        secondary={
          <Button type="button" disabled={busy} onClick={close}>
            {m.cancel}
          </Button>
        }
      >
        {!!previous?.slots.length && (
          <Button
            type="button"
            disabled={!available.length}
            onClick={() => {
              setSlots([
                ...slots,
                ...available.map((s) => ({
                  ...strip(s),
                  date: addDays(s.date, 7),
                })),
              ]);
              setCopied(true);
            }}
          >
            {m.copy}
          </Button>
        )}
        {copied && <p role="status">{m.copied}</p>}
        {invalid && <p role="alert">{m.update}</p>}
        {datesOf(current.week).map((date) => (
          <fieldset key={date} className={css.day}>
            <legend>{dateLabel(date)}</legend>
            {kinds.map((kind) => {
              const slot = find(date, kind),
                choice = slot ? (slot.assigneeId ?? 'off') : '';
              return (
                <div key={kind} className={css.choice}>
                  <Select
                    label={m[kind]}
                    aria-label={m[kind] + ' ' + dateLabel(date)}
                    value={choice}
                    onChange={(e) =>
                      update(date, kind, e.target.value, slot?.time ?? null)
                    }
                  >
                    <option value="">{m.undecided}</option>
                    <option value="off">{m.off}</option>
                    {slot && missing(slot.assigneeId) && (
                      <option disabled value={choice}>
                        {m.departed}
                      </option>
                    )}
                    {members.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                      </option>
                    ))}
                  </Select>
                  {slot?.assigneeId && (
                    <Field
                      type="time"
                      label={m.time(kind, dateLabel(date))}
                      value={slot.time ?? ''}
                      onChange={(e) =>
                        update(date, kind, choice, e.target.value || null)
                      }
                    />
                  )}
                </div>
              );
            })}
          </fieldset>
        ))}
      </SaveForm>
    </dialog>
  );
}

export function HandoffBoard({
  week,
  id,
  session,
  slots,
  zone,
  members,
}: {
  week: string;
  id: string;
  session: Session;
  slots: Handoff[];
  zone: string;
  members: Member[];
}) {
  const actor = session.user!.id,
    client = useQueryClient();
  const [four, setFour] = useState(false),
    [selected, select] = useState<string>(),
    [editor, edit] = useState<Editor>(),
    [notice, setNotice] = useState('');
  const root = '/api/workspaces/' + id + '/calendar/handoffs/';
  const query = useQuery({
    queryKey: ['handoffs', actor, id, week],
    queryFn: ({ signal }) =>
      api(root + week, handoffSchedule, undefined, signal),
    enabled: four || !!selected,
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  useLayoutEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  const begin = (data: HandoffSchedule, target: string) => {
    const current = data.weeks.find((row) => row.week === target);
    if (current)
      edit({
        current,
        previous: data.weeks.find((row) => row.week === addDays(target, -7)),
      });
  };
  useLayoutEffect(() => {
    if (selected && query.data && !query.error && !query.isFetching && !editor)
      begin(query.data, selected);
  }, [selected, editor, query.data, query.isFetching, query.error]);
  const close = () => {
    select(undefined);
    edit(undefined);
  };
  const reload = async () => {
    const fresh = await query.refetch();
    if (fresh.error) {
      throw fresh.error;
    }
    if (selected) begin(fresh.data!, selected);
    await client.invalidateQueries({ queryKey: ['calendar', actor, id] });
  };
  const rows = four
    ? query.data?.weeks.filter((row) => row.week >= week)
    : [{ week, slots }];
  const loading = (four || !!selected) && query.isFetching;
  const error = four || selected ? query.error : null;
  return (
    <section aria-label={m.title} className={css.board}>
      <div className={css.bar}>
        <h2>{m.title}</h2>
        <Button
          onClick={() => {
            close();
            setFour(!four);
          }}
        >
          {four ? m.less : m.more}
        </Button>
      </div>
      {notice && <p role="status">{notice}</p>}
      <Revalidation
        pending={loading}
        error={error}
        fallback={
          error ? (
            <ReadError error={error} retry={() => void query.refetch()} />
          ) : undefined
        }
      >
        {!rows ? (
          <Loading />
        ) : (
          rows.map((row) => (
            <div key={row.week} className={css.block}>
              <div className={css.bar}>
                <h3>{weekTitle(row.week)}</h3>
                <Button
                  aria-haspopup="dialog"
                  onClick={() => {
                    setNotice('');
                    select(row.week);
                  }}
                >
                  {m.edit(weekNumber(row.week))}
                </Button>
              </div>
              {row.slots.length ? (
                <HandoffTable
                  week={row.week}
                  slots={row.slots}
                  members={four ? query.data!.members : members}
                />
              ) : (
                !four && <p className={styles.meta}>{m.empty}</p>
              )}
            </div>
          ))
        )}
        {editor && query.data && (
          <WeekEditor
            key={editor.current.week + editor.current.version}
            draft={editor}
            zone={zone}
            members={query.data.members}
            close={close}
            reload={reload}
            save={async (changes) => {
              const current = editor.current;
              await api(root + current.week, handoffWeek, {
                method: 'POST',
                csrf: session.csrfToken,
                body: { expectedVersion: current.version, slots: changes },
              });
              close();
              setNotice(m.saved(weekNumber(current.week)));
              await Promise.all(
                ['calendar', 'weekly', 'handoffs'].map((key) =>
                  client.invalidateQueries({ queryKey: [key, actor, id] }),
                ),
              );
            }}
          />
        )}
      </Revalidation>
    </section>
  );
}
