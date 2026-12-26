import { useState } from 'react';
import { Button, Select } from '@kompass/design-system';
import { ideas, type Idea } from '@kompass/contracts/direction';
import { styles } from '../planning/shared';
import { a } from '../planning/annual-messages';
import { ScopedData, type Scope } from './scope';
import { d } from './messages';
const destinations = [
  ['vision', a.vision],
  ['theme', a.theme],
  ['priorities', a.priorities],
  ...[1, 2, 3, 4].map((q) => [
    'priorities' + q,
    a.quarter(q) + ' · ' + a.quarterPriorities,
  ]),
];
export function IdeaPicker({
  scope,
  pick,
  milestone = false,
}: {
  scope: Scope;
  pick: (entry: Idea, target: string) => boolean;
  milestone?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState(''),
    [target, setTarget] = useState('vision'),
    [full, setFull] = useState(false);
  const close = () => {
    setOpen(false);
    setSelected('');
    setFull(false);
  };
  if (!open)
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        {d.ideas}
      </Button>
    );
  return (
    <section className={styles.card}>
      <ScopedData scope={scope} path="annual-ideas" schema={ideas}>
        {(all) => {
          const entries = all.filter((v) => !milestone || v.kind === 'dream');
          const key = (entry: Idea) => JSON.stringify(entry);
          const choice = entries.find((x) => key(x) === selected);
          return !entries.length ? (
            <p>{milestone ? d.noDreams : d.noIdeas}</p>
          ) : (
            <div className={styles.form}>
              <p>{milestone ? d.milestone : d.hint}</p>
              <Select
                label={d.source}
                value={choice ? selected : ''}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setFull(false);
                }}
              >
                <option value="">{d.source}</option>
                {(['wheel', 'vision', 'dream'] as const).map((kind) => {
                  const group = entries.filter((x) => x.kind === kind);
                  return (
                    group.length > 0 && (
                      <optgroup key={kind} label={d.sources[kind]}>
                        {group.map((x, i) => (
                          <option key={i} value={key(x)}>
                            {x.context ? x.context + ' · ' + x.text : x.text}
                          </option>
                        ))}
                      </optgroup>
                    )
                  );
                })}
              </Select>
              {choice && <p className={styles.text}>{choice.text}</p>}
              {!milestone && (
                <Select
                  label={d.destination}
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    setFull(false);
                  }}
                >
                  {destinations.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
              <Button
                type="button"
                disabled={!choice}
                onClick={() => {
                  if (choice && pick(choice, target)) close();
                  else setFull(true);
                }}
              >
                {d.append}
              </Button>
              {full && <p role="alert">{d.full}</p>}
            </div>
          );
        }}
      </ScopedData>
      <Button type="button" onClick={close}>
        {a.cancel}
      </Button>
    </section>
  );
}
