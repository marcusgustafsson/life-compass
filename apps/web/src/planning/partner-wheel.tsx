import { PageHeading } from '../page-help';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Select } from '@kompass/design-system';
import {
  sharedCopies,
  directCopies,
  type SharedCopy,
  type DirectCopy,
} from '@kompass/contracts/planning';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import { ReadError, styles } from './shared';
import { CopyContent } from './sharing';
import { AssessmentRadar, type Dimension } from './radar';
import { sharingMessages as s, wheelMessages as w } from './messages';
import { c } from './comparison-messages';
import {
  conversation,
  pairEntries,
  type Entry,
  type Matches,
} from './comparison';
import css from './comparison.module.css';

type Mode = 'partner' | 'compare';
export function PartnerWheel({
  mode,
  id,
  actor,
  personal,
}: {
  mode: Mode;
  id: string;
  actor: string;
  personal: string;
}) {
  const [params, setParams] = useSearchParams();
  const direct = params.get('audience') === 'direct';
  const query = useQuery({
    queryKey: [direct ? 'direct-wheels' : 'shared', actor, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + (direct ? '/direct-wheels' : '/shared'),
        direct ? directCopies : sharedCopies,
        undefined,
        signal,
      ),
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 15000,
  });
  const refresh = () => void query.refetch();
  if (query.error) return <ReadError error={query.error} retry={refresh} />;
  if (!query.data) return <Loading />;
  return (
    <>
      <PageHeading>{c[mode]}</PageHeading>
      <Select
        label={c.audience}
        value={direct ? 'direct' : 'group'}
        onChange={(event) => {
          const next = new URLSearchParams(params);
          if (event.target.value === 'direct') next.set('audience', 'direct');
          else next.delete('audience');
          setParams(next);
        }}
      >
        <option value="group">{s.whole}</option>
        <option value="direct">{c.direct}</option>
      </Select>
      <p className={styles.lead}>
        {direct ? c.directHelp : mode === 'compare' ? c.compareHelp : c.help}
      </p>
      <Revalidation pending={query.isFetching} reserveSpace fallback={<></>}>
        <Picker
          key={direct ? 'direct' : 'group'}
          direct={direct}
          copies={query.data.copies}
          actor={actor}
          mode={mode}
        />
      </Revalidation>
      <div className={styles.actions}>
        <Button aria-busy={query.isFetching} onClick={refresh}>
          {c.refresh}
        </Button>
        <Link to={'/workspaces/' + personal + '/shared'}>{c.share}</Link>
      </div>
    </>
  );
}
function copyLabels(sorted: SharedCopy[]) {
  const labels = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const row of [...sorted].reverse()) {
    const name = [row.authorName, row.assessedOn, row.title].join(' · ');
    const position = (counts.get(name) ?? 0) + 1;
    counts.set(name, position);
    labels.set(row.id, position === 1 ? name : name + ' · ' + position);
  }
  return (row: SharedCopy) => (
    <option key={row.id} value={row.id}>
      {labels.get(row.id)}
    </option>
  );
}
function Picker({
  copies,
  direct,
  actor,
  mode,
}: {
  copies: (SharedCopy | DirectCopy)[];
  direct: boolean;
  actor: string;
  mode: Mode;
}) {
  const history = mode === 'partner';
  const sorted = [...copies].sort(
    (a, b) =>
      b.assessedOn.localeCompare(a.assessedOn) ||
      b.publishedAt.localeCompare(a.publishedAt),
  );
  const option = copyLabels(sorted);
  const mineFor = (other?: string) =>
    sorted.filter(
      (row) =>
        row.authorId === actor &&
        (!direct || ('recipientId' in row && row.recipientId === other)),
    );
  const others = sorted.filter((row) => row.authorId !== actor);
  const [selected, setSelected] = useState(() => {
    if (!direct || history) return others[0]?.id ?? '';
    const recipients = new Set(
      copies.flatMap((row) =>
        row.authorId === actor && 'recipientId' in row ? [row.recipientId] : [],
      ),
    );
    return (
      (others.find((row) => recipients.has(row.authorId)) ?? others[0])?.id ??
      ''
    );
  });
  const current = others.find((row) => row.id === selected);
  const mine = mineFor(current?.authorId);
  const [own, setOwn] = useState(mine[0]?.id ?? '');
  const [prior, setPrior] = useState('');
  const earlier = current
    ? others
        .slice(others.indexOf(current) + 1)
        .filter((row) => row.authorId === current.authorId)
    : [];
  const second = history
    ? earlier.find((row) => row.id === prior)
    : mine.find((row) => row.id === own);
  if (!others.length)
    return <p role="status">{direct ? c.noDirect : c.noPartner}</p>;
  if (!direct && !history && !mine.length)
    return <p role="status">{c.noMine}</p>;
  return (
    <>
      <div className={css.choices}>
        {!history && mine.length > 0 && (
          <Select
            label={c.ownCopy}
            value={second?.id ?? ''}
            onChange={(e) => setOwn(e.target.value)}
          >
            {!second && <option value="">{c.select}</option>}
            {mine.map(option)}
          </Select>
        )}
        <Select
          label={c.otherCopy}
          value={current?.id ?? ''}
          onChange={(e) => {
            setSelected(e.target.value);
            if (direct)
              setOwn(
                mineFor(
                  others.find((row) => row.id === e.target.value)?.authorId,
                )[0]?.id ?? '',
              );
            setPrior('');
          }}
        >
          {!current && <option value="">{c.select}</option>}
          {others.map(option)}
        </Select>
        {history && earlier.length > 0 && (
          <Select
            label={c.earlier}
            value={second?.id ?? ''}
            onChange={(e) => setPrior(e.target.value)}
          >
            <option value="">{c.none}</option>
            {earlier.map(option)}
          </Select>
        )}
      </div>
      {direct && current && !history && !mine.length && (
        <p role="status">{c.noPair}</p>
      )}
      {(!current || (!second && (history ? !!prior : !!own))) && (
        <p role="status">{c.notFound}</p>
      )}
      {current && second ? (
        <Pairing
          key={current.id + second.id}
          left={history ? current : second}
          right={history ? second : current}
          history={history}
        />
      ) : current && history ? (
        <Results
          key={current.id}
          left={current}
          pairs={current.entries.map((left) => ({ left }))}
          history={false}
        />
      ) : null}
      {history && current && (
        <details className={css.disclosure} key={'fields-' + current.id}>
          <summary>{c.details}</summary>
          <CopyContent copy={current} />
        </details>
      )}
    </>
  );
}
function displayName(entries: Entry[], i: number) {
  const name = entries[i]!.areaTitle;
  return entries.filter((e) => e.areaTitle === name).length > 1
    ? name + ' · ' + (i + 1)
    : name;
}
function Pairing({
  left,
  right,
  history,
}: {
  left: SharedCopy;
  right: SharedCopy;
  history: boolean;
}) {
  const [matches, setMatches] = useState<Matches>({});
  const pairs = pairEntries(left.entries, right.entries, matches);
  const unmatched = right.entries.flatMap((_, i) =>
    Object.values(matches).includes(i) ? [] : [displayName(right.entries, i)],
  );
  return (
    <>
      <section
        className={styles.card + ' ' + css.mapping}
        aria-label={c.mapping}
      >
        <h2>{c.mapping}</h2>
        <p>{history ? c.historyHint : c.pairHint}</p>
        <div className={css.choices}>
          {left.entries.map((_, i) => (
            <Select
              key={i}
              label={c.pair + ' ' + displayName(left.entries, i)}
              value={matches[i] ?? ''}
              onChange={(event) => {
                const value = event.target.value;
                const updated = { ...matches };
                if (value === '') delete updated[i];
                else updated[i] = Number(value);
                setMatches(updated);
              }}
            >
              <option value="">{c.unpaired}</option>
              {right.entries.map((_, j) => (
                <option
                  key={j}
                  value={j}
                  disabled={
                    matches[i] !== j && Object.values(matches).includes(j)
                  }
                >
                  {displayName(right.entries, j)}
                </option>
              ))}
            </Select>
          ))}
        </div>
        {unmatched.length > 0 && (
          <p className={css.unmatched}>
            {c.unmatched} · {unmatched.join(', ')}
          </p>
        )}
      </section>
      {pairs.length ? (
        <Results left={left} right={right} history={history} pairs={pairs} />
      ) : (
        <p>{c.choose}</p>
      )}
    </>
  );
}

type Pair = { left: Entry; right?: Entry };
const dimensions = ['satisfaction', 'importance', 'target'] as const;
function series(copy: SharedCopy, entries: Entry[]) {
  return {
    assessedOn: copy.assessedOn,
    entries: entries.map((row, i) => ({
      areaId: String(i),
      satisfaction: row.satisfaction ?? null,
      importance: row.importance ?? null,
      target: row.target ?? null,
    })),
  };
}
function Results({
  left,
  right,
  pairs,
  history,
}: {
  left: SharedCopy;
  right?: SharedCopy;
  history: boolean;
  pairs: Pair[];
}) {
  const [dimension, setDimension] = useState<Dimension>('satisfaction');
  const first = right ? (history ? c.now : c.me) : left.authorName;
  const second = history ? c.earlierLabel : right?.authorName;
  const title = history ? c.history : right ? c.result : left.title;
  const prompts = new Map<ReturnType<typeof conversation>[number], string[]>();
  if (right && !history) {
    for (const pair of pairs) {
      if (!pair.right) continue;
      for (const topic of conversation(pair.left, pair.right)) {
        const areas = prompts.get(topic) ?? [];
        areas.push(pair.left.areaTitle);
        prompts.set(topic, areas);
      }
    }
  }
  return (
    <>
      <section className={styles.card + ' ' + css.visual} aria-label={title}>
        <div className={css.heading}>
          <h2>{title}</h2>
          <Select
            label={right ? c.value : c.singleValue}
            value={dimension}
            onChange={(e) => setDimension(e.target.value as Dimension)}
          >
            {dimensions.map((key) => (
              <option key={key} value={key}>
                {w.modes[key]}
              </option>
            ))}
          </Select>
        </div>
        <div
          className={
            pairs.length >= 3 && pairs.length <= 12 ? css.diagram : undefined
          }
        >
          <AssessmentRadar
            dimension={dimension}
            current={series(
              left,
              pairs.map((p) => p.left),
            )}
            previous={
              right
                ? series(
                    right,
                    pairs.map((p) => p.right!),
                  )
                : undefined
            }
            labels={[first, second ?? '']}
          />
          <div>
            <table className={css.table}>
              <caption>
                {w.modes[dimension]} · {c.legend}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{c.area}</th>
                  <th scope="col">{first}</th>
                  {right && <th scope="col">{second}</th>}
                </tr>
              </thead>
              <tbody>
                {pairs.map(({ left: a, right: b }, i) => (
                  <tr key={i}>
                    <th scope="row">
                      {i + 1} · {a.areaTitle}
                      {b && b.areaTitle !== a.areaTitle && (
                        <small>{b.areaTitle}</small>
                      )}
                    </th>
                    {[a, ...(b ? [b] : [])].map((row, j) => (
                      <td key={j}>
                        {row[dimension] ?? w.missing}
                        {row[dimension] != null && (
                          <div aria-hidden="true" className={css.track}>
                            <span
                              style={{ width: row[dimension] * 10 + '%' }}
                            />
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={css.note}>{c.missing}</p>
          </div>
        </div>
      </section>
      {right && !history && (
        <section
          aria-label={c.topics}
          className={styles.card + ' ' + css.topics}
        >
          <h2>{c.topics}</h2>
          {prompts.size ? (
            [...prompts].map(([topic, areas]) => (
              <div key={topic}>
                <h3>{c.reasons[topic]}</h3>
                <p className={css.areas}>{areas.join(' · ')}</p>
                <p>{c[topic]}</p>
              </div>
            ))
          ) : (
            <p>{c.more}</p>
          )}
        </section>
      )}
    </>
  );
}
