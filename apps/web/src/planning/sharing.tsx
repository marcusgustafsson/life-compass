import { PageHeading } from '../page-help';
import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { groupDetailSchema, type Session } from '@kompass/contracts/accounts';
import { overviewSchema } from '@kompass/contracts/overview';
import {
  sharedCopies,
  directCopies,
  directCopy,
  sharedCopy,
  sharedField,
  type SharedCopy,
  type Assessment,
  type SharedField,
} from '@kompass/contracts/planning';
import { z } from 'zod';
import { Button, Field, Select } from '@kompass/design-system';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { selectorLabel } from '../workspace-navigation';
import { WorkspaceFrame, SaveForm, ReadError, styles } from './shared';
import { m, wheelMessages as w, sharingMessages as s } from './messages';
export function CopyContent({
  copy,
}: {
  copy: Pick<
    SharedCopy,
    'title' | 'assessedOn' | 'authorName' | 'destinationName' | 'entries'
  > & { recipientName?: string };
}) {
  return (
    <>
      <h2>{copy.title}</h2>
      <p>
        {s.readOnly} · {s.by} {copy.authorName}
      </p>
      <p>
        {s.date}: {copy.assessedOn} · {copy.recipientName ? s.within : s.to}{' '}
        {copy.destinationName}
      </p>
      <p>
        <strong>
          {copy.recipientName ? s.only(copy.recipientName) : s.whole}
        </strong>
      </p>
      {copy.entries.map((entry, index) => (
        <section key={index} className={styles.row}>
          <h3>{entry.areaTitle}</h3>
          {sharedField.options
            .filter((field) => entry[field] !== undefined)
            .map((field) => (
              <p className={styles.text} key={field}>
                <strong>{w[field]}: </strong>
                {entry[field]}
              </p>
            ))}
        </section>
      ))}
    </>
  );
}
export function ShareComposer({
  assessment,
  session,
}: {
  assessment: Assessment;
  session: Session;
}) {
  const [open, setOpen] = useState(false);
  return open ? (
    <Composer
      key={assessment.id}
      assessment={assessment}
      session={session}
      close={() => setOpen(false)}
    />
  ) : (
    <Button onClick={() => setOpen(true)}>{s.open}</Button>
  );
}
function Composer({
  assessment,
  session,
  close,
}: {
  assessment: Assessment;
  session: Session;
  close: () => void;
}) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['share-destinations', session.user!.id, assessment.id],
    queryFn: ({ signal }) =>
      api('/api/overview', overviewSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [audience, setAudience] = useState('');
  const [destination, setDestination] = useState(''),
    [title, setTitle] = useState<string>(s.defaultTitle),
    [areas, setAreas] = useState<string[]>([]),
    [byArea, setByArea] = useState<Record<string, SharedField[]>>({}),
    [preview, setPreview] = useState(false),
    [published, setPublished] = useState(false),
    [validation, setValidation] = useState(false);
  const groupId = query.data?.workspaces.find(
    (w) => w.id === destination,
  )?.groupId;
  const members = useQuery({
    queryKey: ['wheel-recipients', session.user!.id, groupId],
    enabled: !!groupId && !published,
    queryFn: ({ signal }) =>
      api('/api/groups/' + groupId, groupDetailSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    gcTime: 0,
  });
  const people =
    members.data?.members.filter((m) => m.userId !== session.user!.id) ?? [];
  const recipient = people.find((m) => m.userId === audience);
  const nameOf = (member: (typeof people)[number]) =>
    people.some(
      (m) => m.userId !== member.userId && m.displayName === member.displayName,
    )
      ? member.displayName + ' · ' + member.userId
      : member.displayName;
  const validAudience =
    audience === 'group' ||
    (recipient && !members.error && !members.isFetching);
  if (query.error)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (query.isPending || query.isFetching) return <Loading />;
  const groups = query.data.workspaces.filter((x) => x.kind === 'group');
  const group = groups.find((g) => g.id === destination);
  if (published)
    return (
      <div>
        <p role="status">{s.success}</p>
        <Link
          to={'/workspaces/' + session.user!.personalWorkspaceId + '/shared'}
        >
          {m.shared}
        </Link>
        {recipient && (
          <p>
            <Link
              to={
                '/workspaces/' +
                destination +
                '/wheel?view=compare&audience=direct'
              }
            >
              {s.viewDirect}
            </Link>
          </p>
        )}
      </div>
    );
  const selected = assessment.entries.filter((e) => areas.includes(e.areaId));
  const selections = selected.map((e) => ({
    areaId: e.areaId,
    fields: byArea[e.areaId] ?? [],
  }));
  const entries = selected.map((e) => ({
    areaTitle: e.areaTitle,
    ...Object.fromEntries(
      (byArea[e.areaId] ?? []).map((field) => [field, e[field]]),
    ),
  }));
  if (preview && group && validAudience)
    return (
      <section aria-label={s.previewTitle} className={styles.card}>
        <h2>{s.previewTitle}</h2>
        <p>{recipient ? s.directNotice : s.notice}</p>
        <CopyContent
          copy={{
            title,
            assessedOn: assessment.assessedOn,
            authorName: session.user!.displayName,
            ...(recipient ? { recipientName: nameOf(recipient) } : {}),
            destinationName: selectorLabel(group, query.data.workspaces),
            entries,
          }}
        />
        <SaveForm
          label={s.confirm}
          reload={async () => {
            setPreview(false);
            if (recipient) await members.refetch();
            await client.invalidateQueries({ queryKey: ['session'] });
          }}
          action={async () => {
            await api(
              '/api/workspaces/' +
                assessment.workspaceId +
                '/assessments/' +
                assessment.id +
                (recipient ? '/share-direct' : '/share'),
              recipient ? directCopy : sharedCopy,
              {
                method: 'POST',
                csrf: session.csrfToken,
                body: {
                  title,
                  destinationWorkspaceId: destination,
                  expectedAuthorName: session.user!.displayName,
                  selections,
                  ...(recipient
                    ? {
                        recipientId: recipient.userId,
                        expectedRecipientName: recipient.displayName,
                      }
                    : {}),
                },
              },
            );
            setPublished(true);
          }}
          secondary={
            <Button type="button" onClick={() => setPreview(false)}>
              {s.back}
            </Button>
          }
        />
      </section>
    );
  return (
    <section aria-label={s.choose} className={styles.card}>
      <h2>{s.choose}</h2>
      {!groups.length ? (
        <p>{s.noGroups}</p>
      ) : (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !group ||
              !validAudience ||
              !selections.length ||
              selections.some((row) => !row.fields.length)
            ) {
              setValidation(true);
              return;
            }
            setTitle(title.trim());
            setPreview(true);
          }}
        >
          <Select
            label={s.group}
            value={destination}
            required
            onChange={(e) => {
              setDestination(e.target.value);
              setAudience('');
              setPreview(false);
            }}
          >
            <option value="">{s.chooseGroup}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {selectorLabel(g, query.data.workspaces)}
              </option>
            ))}
          </Select>
          {group && (
            <>
              <Select
                label={s.audience}
                value={audience}
                required
                onChange={(e) => {
                  setAudience(e.target.value);
                  setPreview(false);
                }}
              >
                <option value="">{s.chooseAudience}</option>
                {!members.error &&
                  people.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {s.only(nameOf(member))}
                    </option>
                  ))}
                <option value="group">{s.whole}</option>
              </Select>
              {members.error ? (
                <ReadError
                  error={members.error}
                  retry={() => void members.refetch()}
                />
              ) : members.isFetching ? (
                <Loading />
              ) : (
                audience && !validAudience && <p role="alert">{s.memberGone}</p>
              )}
            </>
          )}
          <Field
            label={s.title}
            hint={s.titleHint}
            value={title}
            required
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
          />
          <fieldset className={styles.fieldset}>
            <legend>{s.areas}</legend>
            {assessment.entries.map((e) => (
              <label key={e.areaId} className={styles.check}>
                <input
                  type="checkbox"
                  checked={areas.includes(e.areaId)}
                  onChange={(event) => {
                    setByArea({ ...byArea, [e.areaId]: [] });
                    setAreas(
                      event.target.checked
                        ? [...areas, e.areaId]
                        : areas.filter((id) => id !== e.areaId),
                    );
                  }}
                />
                {e.areaTitle}
              </label>
            ))}
          </fieldset>
          {selected.map((entry) => {
            const fields = byArea[entry.areaId] ?? [];
            return (
              <fieldset key={entry.areaId} className={styles.fieldset}>
                <legend>
                  {s.fields} · {entry.areaTitle}
                </legend>
                {sharedField.options
                  .filter(
                    (field) => entry[field] !== null && entry[field] !== '',
                  )
                  .map((field) => (
                    <label key={field} className={styles.check}>
                      <input
                        type="checkbox"
                        checked={fields.includes(field)}
                        onChange={(event) =>
                          setByArea({
                            ...byArea,
                            [entry.areaId]: event.target.checked
                              ? [...fields, field]
                              : fields.filter((f) => f !== field),
                          })
                        }
                      />
                      {w[field]}
                    </label>
                  ))}
              </fieldset>
            );
          })}
          {validation && <p role="alert">{s.missing}</p>}
          <div className={styles.actions}>
            <Button type="submit">{s.preview}</Button>
            <Button type="button" onClick={close}>
              {m.cancel}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
export function SharingPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <Copies key={id} id={id} session={session} />}
    </WorkspaceFrame>
  );
}
function Copies({ id, session }: { id: string; session: Session }) {
  const actor = session.user!.id,
    personal = id === session.user!.personalWorkspaceId,
    client = useQueryClient();
  const sent = useQuery({
    queryKey: ['direct-wheels', actor, id],
    enabled: personal,
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/direct-wheels',
        directCopies,
        undefined,
        signal,
      ),
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const key = ['shared', actor, id];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      api(
        personal
          ? '/api/published-assessments'
          : '/api/workspaces/' + id + '/shared',
        sharedCopies,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  if (query.error)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (query.isPending || query.isFetching) return <Loading />;
  const copies = [
    ...(sent.isFetching || sent.error ? [] : (sent.data?.copies ?? [])),
    ...query.data.copies,
  ];
  return (
    <>
      <PageHeading>{m.shared}</PageHeading>
      <p>{personal ? s.own : s.groupIntro}</p>
      {personal && sent.error && (
        <ReadError error={sent.error} retry={() => void sent.refetch()} />
      )}
      {sent.isFetching && <Loading />}
      {!copies.length && !sent.isFetching && !sent.error && (
        <div className={styles.card}>
          <p>{s.empty}</p>
          <p>{personal ? s.startPrivate : s.startGroup}</p>
          <Link className={styles.link} to={'/workspaces/' + id + '/wheel'}>
            {personal ? s.privateWheel : s.groupWheel}
          </Link>
        </div>
      )}
      <div className={styles.cards}>
        {copies.map((copy) => (
          <article
            key={copy.id}
            aria-label={copy.title}
            className={styles.card}
          >
            <CopyContent copy={copy} />
            {copy.authorId === actor && (
              <SaveForm
                label={s.revoke}
                action={async () => {
                  await api(
                    ('recipientId' in copy
                      ? '/api/direct-wheels/'
                      : '/api/published-assessments/') +
                      copy.id +
                      '/revoke',
                    z.object({ ok: z.boolean() }),
                    { method: 'POST', csrf: session.csrfToken, body: {} },
                  );
                  await client.invalidateQueries({
                    queryKey: [
                      'recipientId' in copy ? 'direct-wheels' : 'shared',
                      actor,
                    ],
                  });
                }}
              />
            )}
          </article>
        ))}
      </div>
    </>
  );
}
