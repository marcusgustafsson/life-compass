import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import { calendarDate, calendarView } from '@kompass/contracts/calendar';
import {
  familyRemoved,
  familySaved,
  type FamilyActivity,
  type FamilyView,
} from '@kompass/contracts/family';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { addDays, calendarPath, firstDate, lastDate } from '../calendar/dates';
import { ReadError, SaveForm, styles, useEditor } from '../planning/shared';
import { family as m } from './messages';
import { dates } from './year';
import css from '../planning/exercise.module.css';
import layout from './family.module.css';

type Props = {
  id: string;
  session: Session;
  data: FamilyView & { today: string };
  refresh: () => Promise<void>;
};
const endpoint = (id: string) => '/api/workspaces/' + id + '/family';
function classification(d: FormData) {
  return { kind: d.get('kind'), projectId: d.get('projectId') || null };
}
function Category({
  data,
  activity,
}: {
  data: FamilyView;
  activity?: FamilyActivity;
}) {
  const old = activity?.projectId;
  return (
    <div className={layout.columns}>
      <Select
        label={m.kind}
        name="kind"
        defaultValue={activity?.kind ?? 'experience'}
      >
        {Object.entries(m.kinds).map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </Select>
      <Select label={m.project} name="projectId" defaultValue={old ?? ''}>
        <option value="">{m.noProject}</option>
        {old && !data.projects.some((p) => p.id === old) && (
          <option value={old}>{m.archivedProject}</option>
        )}
        {data.projects.map((p) => (
          <option value={p.id} key={p.id}>
            {p.title}
          </option>
        ))}
      </Select>
    </div>
  );
}
function Add({
  id,
  session,
  data,
  refresh,
  link,
  close,
}: Props & { link: boolean; close: () => void }) {
  const [day, setDay] = useState(link ? data.today : '');
  const [requestId] = useState(() => crypto.randomUUID());
  const valid = calendarDate.safeParse(day).success;
  const available = useQuery({
    queryKey: ['family-choices', session.user!.id, id, day],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' +
          id +
          '/calendar/view?from=' +
          day +
          '&to=' +
          addDays(day, 1),
        calendarView,
        undefined,
        signal,
      ),
    enabled: link && valid,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const options =
    available.data?.events.filter(
      (e) => !e.archived && !data.activities.some((a) => a.eventId === e.id),
    ) ?? [];
  const max = valid ? addDays(day, 30) : lastDate;
  return (
    <section className={css.panel}>
      <h3>{link ? m.link : m.plan}</h3>
      <SaveForm
        label={link ? m.attach : m.save}
        disabled={
          link && (!options.length || available.isFetching || !!available.error)
        }
        secondary={<Button onClick={close}>{m.cancel}</Button>}
        reload={async () => {
          if (link) await available.refetch();
          await refresh();
        }}
        action={async (d) => {
          const event = options.find((e) => e.id === d.get('eventId'));
          const body = link
            ? { eventId: event?.id, expectedEventVersion: event?.version }
            : {
                requestId,
                title: d.get('title'),
                startDate: day,
                lastDate: d.get('lastDate') || day,
              };
          await api(endpoint(id) + (link ? '/link' : ''), familySaved, {
            method: 'POST',
            csrf: session.csrfToken,
            body: { ...body, ...classification(d) },
          });
          close();
          await refresh();
        }}
      >
        {!link && (
          <Field
            name="title"
            label={m.what}
            required
            maxLength={80}
            pattern=".*\S.*"
            autoFocus
          />
        )}
        <div className={layout.columns}>
          <Field
            type="date"
            min={firstDate}
            max={lastDate}
            label={link ? m.day : m.first}
            required
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
          {link ? (
            valid &&
            (available.error ? (
              <ReadError
                error={available.error}
                retry={() => void available.refetch()}
              />
            ) : available.isFetching ? (
              <Loading />
            ) : options.length ? (
              <Select
                key={day}
                label={m.event}
                name="eventId"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  {m.event}
                </option>
                {options.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                    {e.kind === 'timed' ? ' · ' + e.localStart.slice(11) : ''}
                  </option>
                ))}
              </Select>
            ) : (
              <p role="status">{m.noEvents}</p>
            ))
          ) : (
            <Field
              label={m.last}
              type="date"
              name="lastDate"
              min={day || firstDate}
              max={max > lastDate ? lastDate : max}
              hint={m.optional}
            />
          )}
        </div>
        <Category data={data} />
      </SaveForm>
    </section>
  );
}

function Activity({
  id,
  session,
  data,
  refresh,
  item,
}: Props & { item: FamilyActivity }) {
  const editor = useEditor<{ original: FamilyActivity; remove: boolean }>();
  const project = data.projects.find((p) => p.id === item.projectId);
  const years = new Set([
    item.startDate.slice(0, 4),
    item.lastDate.slice(0, 4),
  ]);
  const edit = editor.value;
  return (
    <article className={css.panel} aria-label={item.title}>
      <div className={css.header}>
        <h3>{item.title}</h3>
        <span>
          {m.kinds[item.kind]} · {dates(item)}
        </span>
      </div>
      {item.highlight && <p className={layout.memory}>{item.highlight}</p>}
      <div className={styles.actions}>
        <Link to={calendarPath(id, item.startDate, 'day')}>{m.calendar}</Link>
        {!item.archived &&
          [...years].map((year) => (
            <Link
              key={year}
              to={'/workspaces/' + id + '/year/' + year}
              state={{
                familyMonth: item.startDate.startsWith(year)
                  ? Number(item.startDate.slice(5, 7))
                  : 1,
              }}
            >
              {m.wheel + year}
            </Link>
          ))}
        {project && (
          <Link to={'/workspaces/' + id + '/projects/' + project.id}>
            {project.title}
          </Link>
        )}
      </div>
      {edit ? (
        <SaveForm
          label={edit.remove ? m.confirm : m.change}
          secondary={<Button onClick={editor.finish}>{m.cancel}</Button>}
          reload={async () => {
            editor.finish();
            await refresh();
          }}
          action={async (d) => {
            const versions = {
              expectedVersion: edit.original.version,
              expectedEventVersion: edit.original.eventVersion,
            };
            const url = endpoint(id) + '/' + item.eventId;
            if (edit.remove)
              await api(url + '/remove', familyRemoved, {
                method: 'POST',
                csrf: session.csrfToken,
                body: versions,
              });
            else
              await api(url + '/edit', familySaved, {
                method: 'POST',
                csrf: session.csrfToken,
                body: {
                  ...versions,
                  ...classification(d),
                  highlight: d.get('highlight'),
                },
              });
            editor.finish();
            await refresh();
          }}
        >
          {edit.remove ? (
            <p>{m.explain}</p>
          ) : (
            <>
              <Textarea
                autoFocus
                label={m.highlight}
                name="highlight"
                maxLength={1000}
                defaultValue={edit.original.highlight}
                hint={m.hint}
              />
              <Category data={data} activity={edit.original} />
            </>
          )}
        </SaveForm>
      ) : (
        <div className={styles.actions}>
          <Button
            onClick={() => editor.open({ original: item, remove: false })}
          >
            {item.highlight ? m.edit : m.add}
          </Button>
          <Button
            className={css.quiet}
            onClick={() => editor.open({ original: item, remove: true })}
          >
            {m.remove}
          </Button>
        </div>
      )}
    </article>
  );
}
export function Activities(props: Props) {
  const { data } = props;
  const editor = useEditor<'plan' | 'link'>();
  const active = data.activities.filter((a) => !a.archived);
  const coming = active.filter((a) => a.lastDate >= data.today);
  const previous = active.filter((a) => a.lastDate < data.today).reverse();
  const archived = data.activities.filter((a) => a.archived);
  const render = (a: FamilyActivity) => (
    <Activity key={a.eventId} {...props} item={a} />
  );
  return (
    <section className={layout.list}>
      <h2>{m.plans}</h2>
      {!coming.length && !editor.value && <p>{m.empty}</p>}
      {editor.value ? (
        <Add {...props} link={editor.value === 'link'} close={editor.finish} />
      ) : (
        <div className={styles.actions}>
          <Button className={css.primary} onClick={() => editor.open('plan')}>
            {m.plan}
          </Button>
          <Button onClick={() => editor.open('link')}>{m.link}</Button>
        </div>
      )}
      {coming.map(render)}
      {previous.length > 0 && (
        <>
          <h2>{m.previous}</h2>
          {previous.map(render)}
        </>
      )}
      {archived.length > 0 && (
        <details>
          <summary>{m.archived}</summary>
          <div className={layout.list}>{archived.map(render)}</div>
        </details>
      )}
    </section>
  );
}
