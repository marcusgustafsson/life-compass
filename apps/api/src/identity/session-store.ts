import type { Session } from 'fastify';
import type { SessionStore } from '@fastify/session';
import type pg from 'pg';
// Absolute, not sliding: 90 days keeps an installed phone app signed in; revoke rows to end sessions early.
export const sessionLifetime = 90 * 24 * 60 * 60 * 1000;
declare module 'fastify' {
  interface Session {
    actorId?: string;
    expiresAt?: number;
    flow?: {
      verifier: string;
      state: string;
      nonce: string;
      returnTo: string;
      createdAt: number;
    };
  }
}
const missing = () =>
  Object.assign(new Error('Session no longer available'), { code: 'ENOENT' });
export function sessionStore(pool: pg.Pool): SessionStore {
  const deadline = (data: Session) =>
    new Date(
      Math.min(
        data.expiresAt ?? Date.now() + sessionLifetime,
        data.cookie.expires
          ? new Date(data.cookie.expires).getTime()
          : Infinity,
      ),
    );
  return {
    get(id, done) {
      void pool
        .query<{ data: Session }>(
          'SELECT data FROM kompass.auth_sessions WHERE id=$1 AND NOT revoked AND expires_at>clock_timestamp()',
          [id],
        )
        .then((r) => done(null, r.rows[0]?.data ?? null), done);
    },
    set(id, data, done) {
      void pool
        .query(
          'INSERT INTO kompass.auth_sessions(id,expires_at,data) SELECT $1,$2,$3 WHERE $2>clock_timestamp() ON CONFLICT(id) DO NOTHING RETURNING id',
          [id, deadline(data), JSON.stringify(data)],
        )
        .then((r) => done(r.rowCount ? undefined : missing()), done);
    },
    compareAndSet(id, generation, data, done) {
      void pool
        .query(
          `UPDATE kompass.auth_sessions SET data=$3,expires_at=LEAST(expires_at,$4) WHERE id=$1 AND NOT revoked AND expires_at>clock_timestamp() AND $4>clock_timestamp() AND COALESCE(data->'__fastifySessionMetadata'->>'generation',id)=$2 RETURNING id`,
          [id, generation, JSON.stringify(data), deadline(data)],
        )
        .then((r) => done(r.rowCount ? undefined : missing()), done);
    },
    destroy(id, done) {
      void pool
        .query(
          "UPDATE kompass.auth_sessions SET revoked=true,data='{}'::jsonb WHERE id=$1",
          [id],
        )
        .then(() => done(), done);
    },
  };
}
