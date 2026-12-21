import { useLayoutEffect, useRef, useState } from 'react';
import type {
  SavedScenario,
  CapitalAssumptions,
} from '@kompass/contracts/capital-scenarios';
import { ScenarioWorkspace } from './library';
import { SaveScenarioForm } from './save-form';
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
      {(id) => (
        <ScenarioWorkspace
          key={session.user!.id + id}
          id={id}
          session={session}
        />
      )}
    </WorkspaceFrame>
  );
}
const asDraft = (a: CapitalAssumptions): ScenarioDraft => ({
  ...a,
  years: String(a.years),
  rateA: String(a.rateA / 100),
  rateB: String(a.rateB / 100),
  inflation: String(a.inflation / 100),
});
export function Calculator({
  id,
  session,
  initialRecord,
  capacity,
  confirmed,
}: {
  id: string;
  session: Session;
  initialRecord: SavedScenario | undefined;
  capacity: boolean;
  confirmed: () => void;
}) {
  const [record, setRecord] = useState(initialRecord),
    [saving, setSaving] = useState<{
      initial: SavedScenario | undefined;
      assumptions: CapitalAssumptions;
    }>();
  const [draft, setDraft] = useState(
      initialRecord ? asDraft(initialRecord.assumptions) : initial,
    ),
    [errors, setErrors] = useState<Partial<Record<Key, string>>>({}),
    [projection, setProjection] = useState<Projection | undefined>(() =>
      initialRecord
        ? projectScenarios(asDraft(initialRecord.assumptions))
        : undefined,
    ),
    [notice, setNotice] = useState(initialRecord ? sm.opened : '');
  const resultHeading = useRef<HTMLHeadingElement>(null),
    form = useRef<HTMLFormElement>(null),
    focusResult = useRef(true),
    saveButton = useRef<HTMLButtonElement>(null),
    restoreSave = useRef(false);
  useLayoutEffect(() => {
    if (!saving && restoreSave.current) {
      restoreSave.current = false;
      saveButton.current?.focus();
    }
  }, [saving]);
  const loaded = (row: SavedScenario, focus: boolean) => {
    setRecord(row);
    setDraft(asDraft(row.assumptions));
    setErrors({});
    focusResult.current = focus;
    setProjection(projectScenarios(asDraft(row.assumptions)));
    setSaving(undefined);
    setNotice(row.archived ? sm.archivedNotice : sm.opened);
  };
  useLayoutEffect(() => {
    if (projection && focusResult.current) resultHeading.current?.focus();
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
          focusResult.current = true;
          setProjection(projectScenarios(draft));
        }}
      >
        {record && (
          <p className={css.recordName}>
            {record.title} · {sm.version(record.version)}
          </p>
        )}
        {record?.archived && <p>{sm.archivedNotice}</p>}
        <h2>{sm.assumptions}</h2>
        <fieldset className={css.calculatorFields} disabled={!!saving}>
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
        </fieldset>
        <p className={css.note}>{sm.exampleHint}</p>
        {notice && <p role="status">{notice}</p>}
        {!projection && <p>{sm.dirty}</p>}
      </form>
      {projection && !saving && (
        <div className={css.actions}>
          <Button
            ref={saveButton}
            disabled={record ? record.archived : capacity}
            onClick={() =>
              setSaving({
                initial: record,
                assumptions: projection.assumptions,
              })
            }
          >
            {record ? sm.update : sm.saveTitle}
          </Button>
          {record && (
            <Button
              disabled={capacity}
              onClick={() =>
                setSaving({
                  initial: undefined,
                  assumptions: projection.assumptions,
                })
              }
            >
              {sm.copy}
            </Button>
          )}
        </div>
      )}
      {saving && (
        <SaveScenarioForm
          workspace={id}
          csrf={session.csrfToken}
          assumptions={saving.assumptions}
          initial={saving.initial}
          copyTitle={record?.title ?? ''}
          cancel={() => {
            restoreSave.current = true;
            setSaving(undefined);
          }}
          done={(row, focus) => {
            loaded(row, focus);
            confirmed();
          }}
          reload={loaded}
        />
      )}
      <p className={css.note}>{sm.warning}</p>
      <p className={css.note}>{sm.method}</p>
      {projection && (
        <ScenarioResults projection={projection} headingRef={resultHeading} />
      )}
    </>
  );
}
