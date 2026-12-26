import { Fragment, useEffect, useRef, useId, useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import type {
  CalendarEvent,
  CalendarView,
  EventInput,
} from '@kompass/contracts/calendar';
import { SaveForm, styles } from '../planning/shared';
import { cm } from './messages';
import { addDays, firstDate, lastDate } from './dates';
const text = (data: FormData, name: string) => String(data.get(name) ?? '');
export function EventForm({
  event,
  suggestion,
  data,
  date,
  save,
  reload,
  cancel,
}: {
  event: CalendarEvent | null;
  suggestion?: { title: string; assignee: string };
  data: CalendarView;
  date: string;
  save: (input: EventInput, archived: boolean) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
  const form = useRef<HTMLElement>(null);
  useEffect(() => {
    form.current
      ?.querySelector<HTMLInputElement>('input[name="title"]')
      ?.focus();
  }, []);
  const [kind, setKind] = useState(event?.kind ?? 'all_day');
  const [start, setStart] = useState(
    event?.kind === 'all_day' ? event.startDate : date,
  );
  const [end, setEnd] = useState(
    event?.kind === 'all_day' ? addDays(event.endDate, -1) : date,
  );
  const initialPeople =
    event?.participants ??
    data.assignees.filter((p) => p.id === suggestion?.assignee);
  const [selected, setSelected] = useState(initialPeople);
  const [known, setKnown] = useState(initialPeople);
  const hintId = useId();
  const choices = [
    ...data.assignees,
    ...known.filter((p) => !data.assignees.some((a) => a.id === p.id)),
  ];
  const oldIds = new Set(event?.participants.map((p) => p.id));
  const errors = {
    INVALID_LOCAL_TIME: cm.invalidTime,
    AMBIGUOUS_LOCAL_TIME: cm.ambiguousTime,
  };
  return (
    <section ref={form} className={styles.card}>
      <SaveForm
        label={cm.save}
        reload={reload}
        messages={errors}
        secondary={
          <Button type="button" onClick={cancel}>
            {cm.cancel}
          </Button>
        }
        action={(d) => {
          const common = {
            title: text(d, 'title'),
            description: text(d, 'description'),
            location: text(d, 'location'),
            category: text(d, 'category') as EventInput['category'],
            participantIds: selected.map((p) => p.id),
          };
          const timing =
            kind === 'all_day'
              ? {
                  kind,
                  startDate: text(d, 'startDate'),
                  endDate: addDays(text(d, 'lastDate'), 1),
                }
              : {
                  kind,
                  localStart: text(d, 'localStart'),
                  timeZone: text(d, 'timeZone'),
                  durationMinutes: Number(text(d, 'durationMinutes')),
                  disambiguation: text(d, 'disambiguation') as
                    'reject' | 'earlier' | 'later',
                };
          return save({ ...common, ...timing }, d.get('archived') === 'on');
        }}
      >
        <Field
          label={cm.name}
          name="title"
          required
          maxLength={80}
          defaultValue={event?.title ?? suggestion?.title ?? ''}
        />
        <Textarea
          label={cm.description}
          name="description"
          maxLength={4000}
          defaultValue={event?.description ?? ''}
        />
        <Field
          label={cm.location}
          name="location"
          maxLength={200}
          defaultValue={event?.location ?? ''}
        />
        <Select
          label={cm.category}
          name="category"
          defaultValue={event?.category ?? 'activity'}
        >
          {Object.entries(cm.categories).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          label={cm.kind}
          value={kind}
          onChange={(e) => setKind(e.target.value as 'all_day' | 'timed')}
        >
          <option value="all_day">{cm.allDay}</option>
          <option value="timed">{cm.timed}</option>
        </Select>
        {kind === 'all_day' ? (
          <Fragment key="all_day">
            <Field
              label={cm.firstDay}
              name="startDate"
              type="date"
              required
              min={firstDate}
              max={lastDate}
              value={start}
              onChange={(e) => {
                const next = e.target.value;
                if (next && (start === end || end < next)) setEnd(next);
                setStart(next);
              }}
            />
            <Field
              label={cm.lastDay}
              name="lastDate"
              type="date"
              required
              min={start || firstDate}
              max={
                start && addDays(start, 30) < lastDate
                  ? addDays(start, 30)
                  : lastDate
              }
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </Fragment>
        ) : (
          <Fragment key="timed">
            <Field
              label={cm.start}
              name="localStart"
              type="datetime-local"
              required
              min={firstDate + 'T00:00'}
              max={lastDate + 'T23:59'}
              defaultValue={
                event?.kind === 'timed' ? event.localStart : date + 'T09:00'
              }
            />
            <Field
              label={cm.duration}
              name="durationMinutes"
              type="number"
              required
              min={1}
              max={1440}
              step={1}
              hint={cm.durationHint}
              defaultValue={
                event?.kind === 'timed' ? event.durationMinutes : 60
              }
            />
            <Field
              label={cm.zone}
              name="timeZone"
              required
              maxLength={80}
              hint={cm.zoneHint}
              defaultValue={
                event?.kind === 'timed' ? event.timeZone : data.timeZone
              }
            />
            <Select
              label={cm.overlap}
              name="disambiguation"
              defaultValue={
                event?.kind === 'timed' ? event.disambiguation : 'reject'
              }
            >
              <option value="reject">{cm.reject}</option>
              <option value="earlier">{cm.earlier}</option>
              <option value="later">{cm.later}</option>
            </Select>
          </Fragment>
        )}
        <fieldset className={styles.fieldset}>
          <legend>{cm.participants}</legend>
          <p>{cm.visibility}</p>
          {choices.map((person) => {
            const checked = selected.some((p) => p.id === person.id),
              available = data.assignees.some((p) => p.id === person.id),
              invalid = checked && !available && !oldIds.has(person.id);
            return (
              <div key={person.id}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={checked}
                    aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? hintId + person.id : undefined}
                    disabled={!available && !checked && !oldIds.has(person.id)}
                    ref={(element) => {
                      element?.setCustomValidity(
                        invalid ? cm.unavailableChoice : '',
                      );
                    }}
                    onChange={(e) => {
                      if (e.target.checked)
                        setKnown((rows) =>
                          rows.some((p) => p.id === person.id)
                            ? rows
                            : [...rows, person],
                        );
                      setSelected((rows) =>
                        e.target.checked
                          ? [...rows, person]
                          : rows.filter((p) => p.id !== person.id),
                      );
                    }}
                  />
                  {person.name}
                  {!available
                    ? ' · ' +
                      (oldIds.has(person.id) ? cm.historical : cm.unavailable)
                    : ''}
                </label>
                {invalid && (
                  <p id={hintId + person.id} role="alert">
                    {cm.unavailableChoice}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
        {event && (
          <label className={styles.check}>
            <input
              type="checkbox"
              name="archived"
              defaultChecked={event.archived}
            />
            {cm.archived}
          </label>
        )}
      </SaveForm>
    </section>
  );
}
