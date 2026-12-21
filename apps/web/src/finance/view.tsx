import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import {
  snapshotDTO,
  financeSnapshot,
  type CurrencyTotal,
} from '@kompass/contracts/finance';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { Revalidation, accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import { ReadError } from '../planning/shared';
import { fm } from './messages';
import css from './styles.module.css';
export const money = (amount: string, currency: string) =>
  amount.replace('.', ',') + ' ' + currency;
export function Totals({
  values,
  labelled = false,
}: {
  values: CurrencyTotal[];
  labelled?: boolean;
}) {
  return (
    <div className={css.totals}>
      {values.map((row) => (
        <section
          key={row.currency}
          className={css.total}
          aria-label={labelled ? fm.balance(row.currency) : undefined}
        >
          <h3>{row.currency}</h3>
          <dl>
            <div>
              <dt>{fm.assets}</dt>
              <dd>{money(row.assets, row.currency)}</dd>
            </div>
            <div>
              <dt>{fm.liabilities}</dt>
              <dd>{money(row.liabilities, row.currency)}</dd>
            </div>
            <div>
              <dt>{fm.net}</dt>
              <dd>{money(row.net, row.currency)}</dd>
            </div>
          </dl>
        </section>
      ))}
    </div>
  );
}
export function SnapshotFacts({
  value,
}: {
  value: z.infer<typeof financeSnapshot>;
}) {
  return (
    <>
      <p>
        {fm.asOf}: {value.asOf} ({value.timeZone})
      </p>
      {value.note && <p className={css.note}>{value.note}</p>}
      <Totals values={value.totals} />
      {value.accounts.length === 0 ? (
        <p>{fm.emptySnapshot}</p>
      ) : (
        <ul className={css.facts}>
          {value.accounts.map((row) => (
            <li key={row.id}>
              <h4>{row.title}</h4>
              <p>
                {row.kind === 'asset' ? fm.asset : fm.liability} ·{' '}
                {money(row.amount, row.currency)}
              </p>
              {row.note && <p className={css.note}>{row.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
export function SnapshotDetails({
  actor,
  workspace,
  id,
}: {
  actor: string;
  workspace: string;
  id: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className={css.details}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{fm.details}</summary>
      {open && <DetailBody actor={actor} workspace={workspace} id={id} />}
    </details>
  );
}
function DetailBody({
  actor,
  workspace,
  id,
}: {
  actor: string;
  workspace: string;
  id: string;
}) {
  const query = useQuery({
    queryKey: ['finance-snapshot-detail', actor, workspace, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + workspace + '/finance/snapshots/' + id,
        snapshotDTO,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : undefined
      }
    >
      {query.data ? <SnapshotFacts value={query.data.snapshot} /> : <Loading />}
    </Revalidation>
  );
}
