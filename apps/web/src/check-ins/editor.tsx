import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  moods,
  needs,
  type CheckInCommand,
  type Entry,
  type Journal,
  type Perspective as Values,
  type Audience,
} from '@kompass/contracts/check-ins';
import { t } from './messages';
import css from './style.module.css';
import { Perspective } from './perspective';

type Recipients = Journal['recipients'];
export const keyFor = (p: Audience) => p.groupId + '/' + p.recipientId;
export function labelFor(person: Recipients[number], people: Recipients) {
  const label = person.name + ' · ' + person.groupName;
  const same = people.filter(
    (p) => p.name === person.name && p.groupName === person.groupName,
  );
  if (same.length === 1) return label;
  const suffix = (id: string) => id.slice(0, 8);
  const short = (p: Recipients[number]) =>
    suffix(p.groupId) + ' / ' + suffix(p.recipientId);
  const collision = same.some(
    (p) => keyFor(p) !== keyFor(person) && short(p) === short(person),
  );
  return label + ' · ' + (collision ? keyFor(person) : short(person));
}
type Props = {
  today: string;
  recipients: Recipients;
  entry?: Entry;
  shareOnly?: boolean;
  busy: boolean;
  save: (command: CheckInCommand) => void;
  cancel: () => void;
};
export function Editor({
  today,
  recipients,
  entry,
  shareOnly = false,
  busy,
  save,
  cancel,
}: Props) {
  const [step, go] = useState(shareOnly ? 4 : 0);
  const [day, setDay] = useState(entry?.day ?? today);
  const [mood, choose] = useState<Values['mood'] | undefined>(entry?.mood);
  const [energy, rate] = useState<number | null>(entry?.energy ?? null);
  const [selected, select] = useState<Values['needs']>(entry?.needs ?? []);
  const [note, write] = useState(entry?.note ?? '');
  const [share, setShare] = useState(shareOnly);
  const [recipient, pick] = useState('');
  const person = recipients.find((p) => keyFor(p) === recipient);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    if (window.innerWidth <= 760)
      heading.current?.scrollIntoView?.({ block: 'start' });
  }, [step]);
  const data = mood ? { day, mood, energy, needs: selected, note } : null;
  const audience =
    share && person
      ? { recipientId: person.recipientId, groupId: person.groupId }
      : null;
  function submit() {
    if (!data || busy || (share && !audience)) return;
    if (entry) {
      const existing = { id: entry.id, expectedVersion: entry.version };
      if (shareOnly && audience)
        save({ ...existing, action: 'share', share: audience });
      else save({ ...existing, action: 'edit', ...data });
    } else save({ ...data, action: 'create', share: audience });
  }
  return (
    <section className={css.card}>
      {!shareOnly && (
        <div className={css.progress}>
          <span>{t.step(step + 1)}</span>
          <progress value={step + 1} max={5} aria-label={t.step(step + 1)} />
        </div>
      )}
      <h2 tabIndex={-1} ref={heading}>
        {t.steps[step]}
      </h2>
      <fieldset
        className={css.fields}
        disabled={busy}
        aria-label={t.steps[step]}
      >
        {step === 0 && (
          <>
            <div className={css.options}>
              {moods.map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="mood"
                    checked={mood === value}
                    onChange={() => choose(value)}
                  />
                  {t.moods[value]}
                </label>
              ))}
            </div>
            <Field
              label={t.day}
              type="date"
              min="1900-01-01"
              max={today}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </>
        )}
        {step === 1 && (
          <>
            <p>{t.energyHint}</p>
            <div className={css.scale}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <label key={n}>
                  <input
                    type="radio"
                    name="energy"
                    checked={energy === n}
                    onChange={() => rate(n)}
                  />
                  {n}
                </label>
              ))}
            </div>
            {energy !== null && (
              <Button onClick={() => rate(null)}>{t.clear}</Button>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <p>{t.needHint}</p>
            <div className={css.options}>
              {needs.map((need) => (
                <label key={need}>
                  <input
                    type="checkbox"
                    checked={selected.includes(need)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...selected, need]
                          : selected.filter((v) => v !== need),
                      )
                    }
                  />
                  {t.needs[need]}
                </label>
              ))}
            </div>
          </>
        )}
        {step === 3 && (
          <Textarea
            label={t.prompt}
            hint={t.only}
            maxLength={2000}
            value={note}
            autoComplete="off"
            onChange={(e) => write(e.target.value)}
          />
        )}
        {step === 4 && data && (
          <>
            {!shareOnly && (
              <div className={css.options}>
                <label>
                  <input
                    type="radio"
                    name="sharing"
                    checked={!share}
                    onChange={() => {
                      setShare(false);
                      pick('');
                    }}
                  />
                  {t.private}
                </label>
                {!entry && !!recipients.length && (
                  <label>
                    <input
                      type="radio"
                      name="sharing"
                      checked={share}
                      onChange={() => setShare(true)}
                    />
                    {t.partner}
                  </label>
                )}
              </div>
            )}
            {entry?.share && <p>{t.editHint}</p>}
            {!recipients.length && <p>{t.solo}</p>}
            {share && (
              <>
                <p>{t.together}</p>
                <Select
                  label={t.recipient}
                  value={person ? recipient : ''}
                  onChange={(e) => pick(e.target.value)}
                >
                  <option value="">{t.choose}</option>
                  {recipients.map((p) => (
                    <option key={keyFor(p)} value={keyFor(p)}>
                      {labelFor(p, recipients)}
                    </option>
                  ))}
                </Select>
                <p>{t.only}</p>
              </>
            )}
            {person && share ? (
              <section aria-label={t.preview} className={css.preview}>
                <h3>{t.preview}</h3>
                <span>
                  {t.recipient} · {labelFor(person, recipients)}
                </span>
                <Perspective value={data} />
              </section>
            ) : (
              !share && <Perspective value={data} />
            )}
          </>
        )}
        <div className={css.actions}>
          {step > 0 && !shareOnly && (
            <Button onClick={() => go(step - 1)}>{t.back}</Button>
          )}
          {step < 4 ? (
            <Button
              className={css.primary}
              disabled={!mood || !day || day < '1900-01-01' || day > today}
              onClick={() => go(step + 1)}
            >
              {t.next}
            </Button>
          ) : (
            <Button
              className={css.primary}
              disabled={share && !person}
              onClick={submit}
            >
              {shareOnly ? t.confirm : share ? t.send : t.save}
            </Button>
          )}
          <Button className={css.quiet} onClick={cancel}>
            {t.cancel}
          </Button>
        </div>
      </fieldset>
    </section>
  );
}
