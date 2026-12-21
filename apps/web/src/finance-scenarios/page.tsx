import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Session } from '@kompass/contracts/accounts';
import { Button, Field, Select } from '@kompass/design-system';
import { WorkspaceFrame } from '../planning/shared';
import {
  scenarioInput,
  projectScenarios,
  type ScenarioDraft,
  type Projection,
} from './model';
import { ScenarioResults } from './results';
import { sm } from './messages';
import css from './styles.module.css';
const initial: ScenarioDraft = {
  start: '0',
  monthly: '0',
  years: '10',
  rateA: '0',
  rateB: '0',
  inflation: '0',
  currency: 'SEK',
};
const example: ScenarioDraft = {
  start: '100000',
  monthly: '1500',
  years: '10',
  rateA: '2',
  rateB: '5',
  inflation: '2',
  currency: 'SEK',
};
type Key = keyof ScenarioDraft;
const fields = [
  'start',
  'monthly',
  'years',
  'rateA',
  'rateB',
  'inflation',
] as const;
export function FinanceScenariosPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <Calculator key={session.user!.id + id} id={id} />}
    </WorkspaceFrame>
  );
}
function Calculator({ id }: { id: string }) {
  const [draft, setDraft] = useState(initial),
    [errors, setErrors] = useState<Partial<Record<Key, string>>>({}),
    [projection, setProjection] = useState<Projection>(),
    [notice, setNotice] = useState('');
  const resultHeading = useRef<HTMLHeadingElement>(null),
    form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    if (projection) resultHeading.current?.focus();
  }, [projection]);
  const replace = (value: ScenarioDraft, message = '') => {
    setDraft(value);
    setErrors({});
    setProjection(undefined);
    setNotice(message);
  };
  return (
    <>
      <header className={css.header}>
        <h1>{sm.title}</h1>
        <p>{sm.intro}</p>
        <p>{sm.local}</p>
        <p>{sm.unchanged}</p>
        <nav className={css.actions} aria-label={sm.title}>
          <Link to={'/workspaces/' + id + '/finance'}>{sm.back}</Link>
          <Link to={'/workspaces/' + id + '/finance/planning'}>
            {sm.planning}
          </Link>
        </nav>
      </header>
      <form
        ref={form}
        noValidate
        className={css.card}
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = scenarioInput.safeParse(draft);
          if (!parsed.success) {
            const next: Partial<Record<Key, string>> = {};
            for (const issue of parsed.error.issues) {
              const key = issue.path[0] as Key;
              next[key] = sm.errors[key];
            }
            setErrors(next);
            setProjection(undefined);
            form.current
              ?.querySelector<HTMLInputElement>(
                '[name="' + String(parsed.error.issues[0]!.path[0]) + '"]',
              )
              ?.focus();
            return;
          }
          setErrors({});
          setNotice('');
          setProjection(projectScenarios(draft));
        }}
      >
        <h2>{sm.assumptions}</h2>
        <div className={css.fields}>
          <Select
            name="currency"
            label={sm.labels.currency}
            hint={sm.currencyHint}
            value={draft.currency}
            onChange={(event) =>
              replace({
                ...draft,
                currency: event.target.value as ScenarioDraft['currency'],
              })
            }
          >
            {['SEK', 'EUR', 'USD'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          {fields.map((key) => (
            <Field
              key={key}
              name={key}
              label={sm.labels[key]}
              hint={
                key === 'years'
                  ? sm.yearsHint
                  : key === 'inflation'
                    ? sm.inflationHint
                    : key === 'start' || key === 'monthly'
                      ? sm.moneyHint
                      : sm.rateHint
              }
              {...(errors[key] ? { error: errors[key] } : {})}
              value={draft[key]}
              inputMode={
                key === 'years'
                  ? 'numeric'
                  : key === 'rateA' || key === 'rateB'
                    ? 'text'
                    : 'decimal'
              }
              maxLength={32}
              onChange={(event) =>
                replace({ ...draft, [key]: event.target.value })
              }
            />
          ))}
        </div>
        <div className={css.actions}>
          <Button type="submit">{sm.calculate}</Button>
          <Button
            type="button"
            onClick={() => replace(example, sm.exampleNotice)}
          >
            {sm.example}
          </Button>
          <Button
            type="button"
            onClick={() => replace(initial, sm.resetNotice)}
          >
            {sm.reset}
          </Button>
        </div>
        <p className={css.note}>{sm.exampleHint}</p>
        {notice && <p role="status">{notice}</p>}
        {!projection && <p>{sm.dirty}</p>}
      </form>
      <p className={css.note}>{sm.warning}</p>
      <p className={css.note}>{sm.method}</p>
      {projection && (
        <ScenarioResults projection={projection} headingRef={resultHeading} />
      )}
    </>
  );
}
