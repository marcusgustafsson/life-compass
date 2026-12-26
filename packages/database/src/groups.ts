import type pg from 'pg';
export interface Identity {
  issuer: string;
  subject: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}
export interface Account {
  id: string;
  email: string;
  displayName: string;
  onboarded: boolean;
  personalWorkspaceId: string;
}
export interface GroupSummary {
  id: string;
  name: string;
  role: 'owner' | 'member';
  workspaceId: string;
}
export interface Member {
  userId: string;
  displayName: string;
  role: 'owner' | 'member';
}
export interface InvitationSummary {
  id: string;
  email: string;
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: string;
}
export async function withActor<T>(
  pool: pg.Pool,
  actor: string,
  action: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('kompass.user_id',$1,true)", [actor]);
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export function createGroupStore(pool: pg.Pool) {
  return {
    async canRegisterInvitation(proof: string): Promise<boolean> {
      const result = await pool.query<{ allowed: boolean }>(
        'SELECT kompass.can_register_invitation($1) AS allowed',
        [proof],
      );
      return result.rows[0]?.allowed === true;
    },
    async provision(identity: Identity): Promise<string> {
      const result = await pool.query<{ id: string }>(
        'SELECT kompass.provision_identity($1,$2,$3,$4,$5) AS id',
        [
          identity.issuer,
          identity.subject,
          identity.email,
          identity.emailVerified,
          identity.displayName,
        ],
      );
      return result.rows[0]!.id;
    },
    profile(actor: string): Promise<Account | null> {
      return withActor(
        pool,
        actor,
        async (c) =>
          (
            await c.query<Account>(
              'SELECT u.id,u.email,u.display_name AS "displayName",u.onboarded,w.id AS "personalWorkspaceId" FROM kompass.users u JOIN kompass.workspaces w ON w.owner_id=u.id WHERE u.id=$1',
              [actor],
            )
          ).rows[0] ?? null,
      );
    },
    onboard(actor: string, displayName: string | null): Promise<void> {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.complete_onboarding($1)', [displayName]);
      });
    },
    list(actor: string): Promise<GroupSummary[]> {
      return withActor(
        pool,
        actor,
        async (c) =>
          (
            await c.query<GroupSummary>(
              `SELECT g.id,g.name,CASE WHEN g.owner_id=$1 THEN 'owner' ELSE 'member' END AS role,w.id AS "workspaceId" FROM kompass.groups g JOIN kompass.workspaces w ON w.group_id=g.id ORDER BY g.created_at,g.id`,
              [actor],
            )
          ).rows,
      );
    },
    detail(
      actor: string,
      id: string,
    ): Promise<(GroupSummary & { members: Member[] }) | null> {
      return withActor(pool, actor, async (c) => {
        const group = (
          await c.query<GroupSummary>(
            `SELECT g.id,g.name,CASE WHEN g.owner_id=$1 THEN 'owner' ELSE 'member' END AS role,w.id AS "workspaceId" FROM kompass.groups g JOIN kompass.workspaces w ON w.group_id=g.id WHERE g.id=$2`,
            [actor, id],
          )
        ).rows[0];
        if (!group) return null;
        const members = (
          await c.query<Member>(
            'SELECT user_id AS "userId",display_name AS "displayName",role FROM kompass.group_member_names($1)',
            [id],
          )
        ).rows;
        return { ...group, members };
      });
    },
    create(actor: string, name: string): Promise<string> {
      return withActor(
        pool,
        actor,
        async (c) =>
          (
            await c.query<{ id: string }>(
              'SELECT kompass.create_group($1) AS id',
              [name],
            )
          ).rows[0]!.id,
      );
    },
    async invitations(
      actor: string,
      groupId: string,
    ): Promise<InvitationSummary[]> {
      return withActor(pool, actor, async (c) => {
        // Explicit owner check distinguishes denied access from an empty list.
        const allowed = (
          await c.query<{ allowed: boolean }>(
            'SELECT kompass.is_group_owner($1) AS allowed',
            [groupId],
          )
        ).rows[0]!.allowed;
        if (!allowed) throw new Error('NOT_FOUND');
        return (
          await c.query<{
            id: string;
            email: string;
            status: InvitationSummary['status'];
            expiresAt: Date;
          }>(
            'SELECT id,email,status,expires_at AS "expiresAt" FROM kompass.invitations WHERE group_id=$1 ORDER BY created_at DESC',
            [groupId],
          )
        ).rows.map((r) => ({ ...r, expiresAt: r.expiresAt.toISOString() }));
      });
    },
    createInvitation(
      actor: string,
      groupId: string,
      email: string,
      tokenHash: string,
    ): Promise<string> {
      return withActor(
        pool,
        actor,
        async (c) =>
          (
            await c.query<{ id: string }>(
              'SELECT kompass.create_invitation($1,$2,$3) AS id',
              [groupId, email, tokenHash],
            )
          ).rows[0]!.id,
      );
    },
    previewInvitation(
      actor: string,
      tokenHash: string,
    ): Promise<{ groupId: string; groupName: string; expiresAt: string }> {
      return withActor(pool, actor, async (c) => {
        const row = (
          await c.query<{
            groupId: string;
            groupName: string;
            expiresAt: Date;
          }>(
            'SELECT group_id AS "groupId",group_name AS "groupName",expires_at AS "expiresAt" FROM kompass.preview_invitation($1)',
            [tokenHash],
          )
        ).rows[0]!;
        return { ...row, expiresAt: row.expiresAt.toISOString() };
      });
    },
    acceptInvitation(actor: string, tokenHash: string): Promise<string> {
      return withActor(
        pool,
        actor,
        async (c) =>
          (
            await c.query<{ id: string }>(
              'SELECT kompass.accept_invitation($1) AS id',
              [tokenHash],
            )
          ).rows[0]!.id,
      );
    },
    revokeInvitation(
      actor: string,
      groupId: string,
      id: string,
    ): Promise<boolean> {
      return withActor(
        pool,
        actor,
        async (c) =>
          (
            await c.query<{ revoked: boolean }>(
              'SELECT kompass.revoke_invitation($1,$2) AS revoked',
              [groupId, id],
            )
          ).rows[0]!.revoked,
      );
    },
    removeMember(
      actor: string,
      groupId: string,
      userId: string,
    ): Promise<void> {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.remove_group_member($1,$2)', [
          groupId,
          userId,
        ]);
      });
    },
    transfer(actor: string, groupId: string, userId: string): Promise<void> {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.transfer_group($1,$2)', [
          groupId,
          userId,
        ]);
      });
    },
  };
}
export type GroupStore = ReturnType<typeof createGroupStore>;
