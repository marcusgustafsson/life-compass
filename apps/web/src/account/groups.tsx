import { PageHeading } from '../page-help';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { Button, Field } from '@kompass/design-system';
import {
  groupSchema,
  groupDetailSchema,
  invitationSchema,
  invitationPreviewSchema,
  type Session,
  type GroupDetail,
} from '@kompass/contracts/accounts';
import { api } from './api';
import { m } from './messages';
import { ActionForm, ErrorNotice, Loading } from './shared';
import styles from './pages.module.css';
const ok = z.object({ ok: z.boolean() });
const identifier = z.object({ id: z.uuid() });
export function GroupsPage({ session }: { session: Session }) {
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['groups', session.user!.id],
    queryFn: ({ signal }) =>
      api('/api/groups', z.array(groupSchema), undefined, signal),
    retry: false,
  });
  return (
    <div className={styles.page}>
      <PageHeading>{m.groups}</PageHeading>
      <p className={styles.lead}>{m.createNote}</p>
      <section className={`${styles.card} ${styles.tinted}`}>
        <h2>{m.personal}</h2>
        <p>{m.personalStart}</p>
        <Link
          className={styles.link}
          to={'/overview/' + session.user!.personalWorkspaceId}
        >
          {m.personalOverview}
        </Link>
      </section>
      {query.isError ? (
        <ErrorNotice error={query.error} retry={() => void query.refetch()} />
      ) : query.isPending || query.isFetching ? (
        <Loading />
      ) : query.data.length ? (
        <ul className={styles.list}>
          {query.data.map((g) => (
            <li className={styles.card} key={g.id}>
              <Link className={styles.link} to={'/groups/' + g.id}>
                {g.name}
              </Link>
              <span className={styles.meta}>
                {g.role === 'owner' ? m.owner : m.member}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{m.empty}</p>
      )}
      <section className={styles.card}>
        <h2>{m.create}</h2>
        <ActionForm
          label={m.create}
          action={async (data) => {
            const result = await api('/api/groups', identifier, {
              method: 'POST',
              csrf: session.csrfToken,
              body: { name: data.get('name') },
            });
            await navigate('/groups/' + result.id);
          }}
        >
          <Field label={m.groupName} name="name" required maxLength={80} />
        </ActionForm>
      </section>
    </div>
  );
}
function Invitations({
  session,
  group,
}: {
  session: Session;
  group: GroupDetail;
}) {
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState('');
  const query = useQuery({
    queryKey: ['invitations', session.user!.id, group.id],
    queryFn: ({ signal }) =>
      api(
        `/api/groups/${group.id}/invitations`,
        z.array(invitationSchema),
        undefined,
        signal,
      ),
    retry: false,
  });
  return (
    <section className={styles.card}>
      <h2>{m.invite}</h2>
      <p>{m.inviteNote}</p>
      <ActionForm
        label={m.createInvite}
        action={async (data) => {
          const result = await api(
            `/api/groups/${group.id}/invitations`,
            z.object({ id: z.uuid(), url: z.url() }),
            {
              method: 'POST',
              csrf: session.csrfToken,
              body: { email: data.get('email') },
            },
          );
          setLink(result.url);
          setCopied('');
          await query.refetch();
        }}
      >
        <Field
          label={m.recipient}
          name="email"
          type="email"
          required
          maxLength={254}
        />
      </ActionForm>
      {link && (
        <div className={styles.row}>
          <Field
            label={m.link}
            value={link}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
            hint={m.linkNote}
          />
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(m.copied);
              } catch {
                setCopied(m.copyFailed);
              }
            }}
          >
            {m.copy}
          </Button>
          <p role="status">{copied}</p>
        </div>
      )}
      <div className={styles.row}>
        <h2>{m.invitations}</h2>
        {query.isError ? (
          <ErrorNotice error={query.error} retry={() => void query.refetch()} />
        ) : query.isPending || query.isFetching ? (
          <Loading />
        ) : query.data.length ? (
          <ul className={styles.list}>
            {query.data.map((inv) => (
              <li key={inv.id} className={styles.row}>
                <span>{inv.email}</span>
                <span className={styles.meta}>
                  {inv.status === 'pending' &&
                  Date.parse(inv.expiresAt) < Date.now()
                    ? m.expired
                    : m[inv.status]}
                </span>
                {inv.status === 'pending' &&
                  Date.parse(inv.expiresAt) > Date.now() && (
                    <ActionForm
                      label={m.revoke(inv.email)}
                      action={async () => {
                        await api(
                          `/api/groups/${group.id}/invitations/${inv.id}/revoke`,
                          z.object({ revoked: z.boolean() }),
                          { method: 'POST', csrf: session.csrfToken, body: {} },
                        );
                        setLink('');
                        await query.refetch();
                      }}
                    />
                  )}
              </li>
            ))}
          </ul>
        ) : (
          <p>{m.noInvitations}</p>
        )}
      </div>
    </section>
  );
}
export function GroupPage({ session }: { session: Session }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['group', session.user!.id, id],
    queryFn: ({ signal }) =>
      api('/api/groups/' + id, groupDetailSchema, undefined, signal),
    retry: false,
  });
  if (query.isError)
    return (
      <ErrorNotice error={query.error} retry={() => void query.refetch()} />
    );
  if (query.isPending || query.isFetching) return <Loading />;
  const group = query.data;
  const refresh = async () => {
    await client.invalidateQueries({
      queryKey: ['group', session.user!.id, id],
    });
    await client.invalidateQueries({ queryKey: ['groups', session.user!.id] });
  };
  return (
    <div className={styles.page}>
      <Link to="/groups">{m.back}</Link>
      <PageHeading>{group.name}</PageHeading>
      <p className={styles.lead}>{m.sharedNote}</p>
      <Link to={'/overview/' + group.workspaceId}>{m.groupOverview}</Link>
      <p>{group.role === 'owner' ? m.ownerNote : m.memberNote}</p>
      <section className={styles.card}>
        <h2>{m.members}</h2>
        <ul className={styles.list}>
          {group.members.map((member) => (
            <li className={styles.row} key={member.userId}>
              <span>
                {member.displayName} ·{' '}
                {member.role === 'owner' ? m.owner : m.member}
              </span>
              {group.role === 'owner' && member.userId !== session.user!.id && (
                <>
                  <ActionForm
                    label={m.remove(member.displayName)}
                    action={async () => {
                      await api(
                        `/api/groups/${group.id}/members/${member.userId}`,
                        ok,
                        { method: 'DELETE', csrf: session.csrfToken },
                      );
                      await refresh();
                    }}
                  />
                  <ActionForm
                    label={m.transfer(member.displayName)}
                    action={async () => {
                      await api(`/api/groups/${group.id}/transfer`, ok, {
                        method: 'POST',
                        csrf: session.csrfToken,
                        body: { userId: member.userId },
                      });
                      await refresh();
                    }}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
      {group.role === 'owner' ? (
        <Invitations key={group.id} group={group} session={session} />
      ) : null}
      {group.role === 'owner' ? (
        <p className={styles.meta}>{m.ownerLeave}</p>
      ) : (
        <ActionForm
          label={m.leave}
          action={async () => {
            await api(
              `/api/groups/${group.id}/members/${session.user!.id}`,
              ok,
              { method: 'DELETE', csrf: session.csrfToken },
            );
            client.removeQueries({ queryKey: ['group', session.user!.id, id] });
            await client.invalidateQueries({
              queryKey: ['groups', session.user!.id],
            });
            await navigate('/groups');
          }}
        />
      )}
    </div>
  );
}
export function JoinPage({ session }: { session: Session }) {
  const { token } = useParams();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['invitation', session.user!.id, token],
    queryFn: ({ signal }) =>
      api(
        '/api/invitations/' + token,
        invitationPreviewSchema,
        undefined,
        signal,
      ),
    retry: false,
    gcTime: 0,
  });
  if (query.isError)
    return (
      <ErrorNotice
        error={query.error}
        invitation
        retry={() => void query.refetch()}
      />
    );
  if (query.isPending || query.isFetching) return <Loading />;
  return (
    <div className={styles.page}>
      <p className={styles.meta}>{m.invitation}</p>
      <PageHeading>{m.join(query.data.groupName)}</PageHeading>
      <p>{m.joinNote}</p>
      <ActionForm
        label={m.accept}
        action={async () => {
          const result = await api(
            `/api/invitations/${token}/accept`,
            identifier,
            { method: 'POST', csrf: session.csrfToken, body: {} },
          );
          await navigate('/groups/' + result.id, { replace: true });
        }}
      />
    </div>
  );
}
