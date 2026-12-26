import { useEffect, useEffectEvent, useState } from 'react';
import { Button, Textarea } from '@kompass/design-system';
import type {
  GuideNotes,
  WeeklyGuide,
  WeeklyGuideCommand,
  WeeklyView,
} from '@kompass/contracts/weekly';
import { ApiError } from '../account/api';
import { styles } from '../planning/shared';
import { gm } from './guide-messages';

type Field = keyof GuideNotes;
const fields: Partial<Record<WeeklyGuide['step'], Field[]>> = {
  checkin: ['needs'],
  calendar: ['together'],
  priorities: ['anticipation', 'omit'],
  responsibilities: ['help'],
};

// Keep only locally edited fields, so a resolved conflict never reverts unrelated notes.
export function useGuideDraft(
  active: WeeklyGuide | undefined,
  show: (v: WeeklyGuide) => void,
  save: (v: WeeklyGuideCommand) => Promise<WeeklyGuide>,
  refresh: () => Promise<WeeklyView>,
  moving: boolean,
) {
  const [changes, change] = useState<GuideNotes>();
  const [mergeBase, merge] = useState<WeeklyGuide>();
  const [saving, setSaving] = useState(false);
  const [failed, fail] = useState(false);
  const [conflict, compare] = useState<WeeklyGuide>();
  const [offline, setOffline] = useState(!navigator.onLine);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const online = () => setOffline(false),
      disconnected = () => setOffline(true);
    window.addEventListener('online', online);
    window.addEventListener('offline', disconnected);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', disconnected);
    };
  }, []);
  useEffect(() => {
    if (!changes) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changes]);
  const flush = useEffectEvent(async () => {
    if (!active || !changes || !navigator.onLine) return;
    setSaving(true);
    try {
      const base = mergeBase ?? active;
      const result = await save({
        step: base.step,
        notes: { ...base.notes, ...changes },
        expectedVersion: base.version,
      });
      merge(undefined);
      show(result);
      change((current) => (current === changes ? undefined : current));
      setSaved(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        try {
          const latest = (await refresh()).guide;
          if (latest) {
            merge(undefined);
            compare(latest);
          } else fail(true);
        } catch {
          fail(true);
        }
      } else fail(true);
    } finally {
      setSaving(false);
    }
  });
  useEffect(() => {
    if (!changes || saving || moving || offline || failed || conflict) return;
    const timer = setTimeout(() => void flush(), 450);
    return () => clearTimeout(timer);
  }, [changes, saving, moving, offline, failed, conflict]);
  const dirty = !!changes || saving;
  const inputs = active && fields[active.step];
  const content = inputs && (
    <>
      <p className={styles.meta}>{gm.audience}</p>
      {inputs.map((field) => (
        <Textarea
          key={field}
          label={gm.notes[field]}
          rows={2}
          maxLength={1000}
          disabled={moving || !!mergeBase}
          value={changes?.[field] ?? active.notes?.[field] ?? ''}
          onChange={(e) => {
            const text = e.currentTarget.value;
            change((old) => ({ ...old, [field]: text }));
            fail(false);
          }}
        />
      ))}
      {conflict && changes ? (
        <div role="alert">
          <p>
            {gm.noteConflict} · {gm.labels[conflict.step]}
          </p>
          {(Object.keys(changes) as Field[]).map((k) => (
            <p key={k}>
              <strong>{gm.notes[k]}</strong> · {conflict.notes?.[k] || gm.blank}
            </p>
          ))}
          <div className={styles.actions}>
            <Button
              onClick={() => {
                merge(conflict);
                compare(undefined);
              }}
            >
              {gm.mine}
            </Button>
            <Button
              onClick={() => {
                change(undefined);
                compare(undefined);
                show(conflict);
                setSaved(false);
              }}
            >
              {gm.theirs}
            </Button>
          </div>
        </div>
      ) : offline ? (
        <p role="status">{gm.offline}</p>
      ) : failed ? (
        <div role="alert">
          <p>{gm.saveError}</p>
          <Button onClick={() => fail(false)}>{gm.retry}</Button>
        </div>
      ) : dirty || saved ? (
        <p role="status">{dirty ? gm.saving : gm.savedNotes}</p>
      ) : null}
    </>
  );
  return { content, dirty, reset: () => setSaved(false) };
}
