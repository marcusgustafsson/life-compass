import { registerResponsibilities } from '../responsibility-routes';
import { registerFamilyRoutes } from '../family-routes';
import { registerCheckIns } from '../check-ins-routes';
import { registerFoodRoutes } from '../food-routes';
import { registerCapitalScenarioRoutes } from '../capital-scenarios-routes';
import { registerFinancePlanningRoutes } from '../finance-planning-routes';
import { registerFinanceRoutes } from '../finance-routes';
import { registerReminderRoutes } from '../reminder-routes';
import { registerPushRoutes } from '../push-routes';
import { registerWeeklyRoutes } from '../weekly-routes';
import { registerRecurrenceRoutes } from '../recurrence-routes';
import { registerCalendarRoutes } from '../calendar-routes';
import { registerEverydayRoutes } from '../everyday-routes';
import { registerAnnualRoutes } from '../annual-routes';
import { registerPlanningRoutes } from '../planning-routes';
import { registerOverviewRoutes } from '../overview-routes';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import session from '@fastify/session';
import csrf from '@fastify/csrf-protection';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';
import { createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';
import { assertRuntimeRole } from '@kompass/database';
import { createGroupStore } from '@kompass/database/groups';
import {
  developmentAccountInput,
  onboardingInput,
  groupInput,
  invitationInput,
  memberInput,
  groupParams,
  invitationParams,
  returnPath,
  sessionSchema,
  groupSchema,
  groupDetailSchema,
  invitationSchema,
  invitationPreviewSchema,
} from '@kompass/contracts/accounts';
import { sessionStore, sessionLifetime } from './session-store';
import type { AuthConfig } from './config';
import { oidcProvider, type IdentityProvider } from './oidc';
export interface AccountsOptions {
  pool: pg.Pool;
  config: AuthConfig;
  provider?: IdentityProvider;
}
const failure = (code: string, statusCode: number) =>
  Object.assign(new Error(code), { statusCode });
function actor(req: FastifyRequest) {
  if (
    !req.session.actorId ||
    !req.session.expiresAt ||
    req.session.expiresAt <= Date.now()
  )
    throw failure('AUTH_REQUIRED', 401);
  return req.session.actorId;
}
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
export async function accountRoutes(
  app: FastifyInstance,
  { pool, config, provider }: AccountsOptions,
) {
  await assertRuntimeRole(pool);
  if (config.mode === 'disabled') {
    app.get('/api/session', async () => ({
      mode: 'disabled',
      user: null,
      csrfToken: '',
    }));
    return;
  }
  const store = createGroupStore(pool);
  const identity =
    provider ?? (config.mode === 'cognito' ? oidcProvider(config) : undefined);
  await app.register(cookie);
  await app.register(session, {
    secret: config.secret,
    store: sessionStore(pool),
    cookieName: 'kompass-session',
    cookie: {
      secure: config.origin.startsWith('https:'),
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: sessionLifetime,
    },
    saveUninitialized: false,
    rolling: false,
  });
  await app.register(csrf, {
    sessionPlugin: '@fastify/session',
    getToken: (req) =>
      typeof req.headers['x-csrf-token'] === 'string'
        ? req.headers['x-csrf-token']
        : undefined,
  });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });
  app.setErrorHandler((error, _req, reply) => {
    const e = error as Error & {
      statusCode?: number;
      validation?: unknown;
      code?: string;
    };
    const codes: Record<string, number> = {
      AUTH_REQUIRED: 401,
      NOT_FOUND: 404,
      INVALID_INVITATION: 404,
      OWNER_REQUIRED: 409,
      CONFLICT: 409,
      MISSION_EXISTS: 409,
      PREVIEW_CHANGED: 409,
      INVALID_INPUT: 400,
      INVALID_LOCAL_TIME: 400,
      AMBIGUOUS_LOCAL_TIME: 400,
      RANGE_TOO_LARGE: 400,
    };
    const status =
      codes[e.message] ??
      (e instanceof z.ZodError || e.validation
        ? 400
        : e.statusCode && e.statusCode < 500
          ? e.statusCode
          : 503);
    reply.code(status).send({
      code: codes[e.message]
        ? e.message
        : status === 400
          ? 'INVALID_INPUT'
          : status === 403
            ? 'FORBIDDEN'
            : status === 429
              ? 'RATE_LIMITED'
              : 'UNAVAILABLE',
    });
  });
  app.addHook('onRequest', (req, reply, done) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      done();
      return;
    }
    if (req.headers.origin !== config.origin) {
      reply.code(403).send({ code: 'FORBIDDEN' });
      return;
    }
    app.csrfProtection(req, reply, done);
  });
  const enrollment =
    config.mode === 'cognito' && config.inviteSignup && config.clientId;
  if (enrollment) {
    app.get(
      '/api/invitation-check',
      { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const proof = /^Bearer ([a-f0-9]{64})$/.exec(
          req.headers.authorization ?? '',
        )?.[1];
        if (!proof || !(await store.canRegisterInvitation(proof)))
          throw failure('NOT_FOUND', 404);
        return reply.code(204).send();
      },
    );
  }
  app.get(
    '/api/session',
    { schema: { response: { 200: json(sessionSchema) } } },
    async (req, reply) => {
      const user =
        req.session.actorId &&
        req.session.expiresAt &&
        req.session.expiresAt > Date.now()
          ? await store.profile(req.session.actorId)
          : null;
      return {
        mode: config.mode,
        ...(config.mode === 'cognito' && { inviteOnly: true }),
        ...(enrollment && !user && { inviteClientId: enrollment }),
        ...(config.mode === 'development' && {
          developmentOrigin: config.origin,
        }),
        user,
        csrfToken: reply.generateCsrf(),
      };
    },
  );
  if (config.mode === 'development')
    app.post(
      '/api/development/accounts',
      {
        schema: { body: json(developmentAccountInput) },
        config: { rateLimit: { max: 15, timeWindow: '1 minute' } },
      },
      async (req, reply) => {
        const input = developmentAccountInput.parse(req.body);
        const id = await store.provision({
          issuer: 'kompass-development',
          subject: input.email,
          email: input.email,
          emailVerified: true,
          displayName: input.displayName,
        });
        await req.session.regenerate();
        req.session.actorId = id;
        req.session.expiresAt = Date.now() + sessionLifetime;
        // Initialize before publishing the rotated session to concurrent tabs.
        reply.generateCsrf();
        return { redirect: input.returnTo ?? '/groups' };
      },
    );
  app.get(
    '/auth/start',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (req, reply) => {
      if (!identity) throw failure('NOT_FOUND', 404);
      const input = z
        .object({
          intent: z.enum(['login', 'signup']).default('login'),
          returnTo: returnPath.default('/groups'),
        })
        .parse(req.query);
      if (config.mode === 'cognito' && input.intent === 'signup')
        throw failure('FORBIDDEN', 403);
      const flow = await identity.begin(
        input.returnTo,
        input.intent === 'signup',
      );
      await req.session.regenerate();
      req.session.flow = flow.flow;
      return reply.redirect(flow.url);
    },
  );
  app.get('/auth/callback', async (req, reply) => {
    if (!identity || !req.session.flow)
      return reply.redirect('/account?error=login');
    const flow = req.session.flow;
    delete req.session.flow;
    // Persist consumption even on provider failure; no authorization code or tokens in logs.
    await req.session.save();
    try {
      const result = await identity.complete(
        new URL(req.raw.url!, config.origin),
        flow,
      );
      const id = await store.provision(result.identity);
      await req.session.regenerate();
      req.session.actorId = id;
      req.session.expiresAt = result.expiresAt;
      reply.generateCsrf();
      const destination = new URL(
        returnPath.parse(flow.returnTo),
        config.origin,
      );
      destination.searchParams.set('auth', 'changed');
      return reply.redirect(destination.pathname + destination.search);
    } catch {
      return reply.redirect('/account?error=login');
    }
  });
  app.post('/auth/logout', async (req, reply) => {
    await req.session.destroy();
    reply.clearCookie('kompass-session', { path: '/' });
    return { redirect: identity?.logoutUrl() ?? '/account' };
  });
  app.post(
    '/api/onboarding',
    { schema: { body: json(onboardingInput) } },
    async (req) => {
      await store.onboard(
        actor(req),
        onboardingInput.parse(req.body).displayName ?? null,
      );
      return { ok: true };
    },
  );
  registerOverviewRoutes(app, pool, actor);
  registerCheckIns(app, pool, actor);
  registerPlanningRoutes(app, pool, actor);
  registerAnnualRoutes(app, pool, actor);
  registerEverydayRoutes(app, pool, actor);
  registerCalendarRoutes(app, pool, actor);
  registerResponsibilities(app, pool, actor);
  registerFamilyRoutes(app, pool, actor);
  registerRecurrenceRoutes(app, pool, actor);
  registerWeeklyRoutes(app, pool, actor);
  registerReminderRoutes(app, pool, actor);
  registerPushRoutes(app, pool, actor, config.pushPublicKey);
  registerFinanceRoutes(app, pool, actor);
  registerFinancePlanningRoutes(app, pool, actor);
  registerFoodRoutes(app, pool, actor);
  registerCapitalScenarioRoutes(app, pool, actor);
  app.get(
    '/api/groups',
    { schema: { response: { 200: json(z.array(groupSchema)) } } },
    async (req) => store.list(actor(req)),
  );
  app.post(
    '/api/groups',
    { schema: { body: json(groupInput) } },
    async (req, reply) => {
      const id = await store.create(
        actor(req),
        groupInput.parse(req.body).name,
      );
      reply.code(201);
      return { id };
    },
  );
  app.get(
    '/api/groups/:id',
    {
      schema: {
        params: json(groupParams),
        response: { 200: json(groupDetailSchema) },
      },
    },
    async (req) => {
      const result = await store.detail(
        actor(req),
        groupParams.parse(req.params).id,
      );
      if (!result) throw failure('NOT_FOUND', 404);
      return result;
    },
  );
  app.get(
    '/api/groups/:id/invitations',
    {
      schema: {
        params: json(groupParams),
        response: { 200: json(z.array(invitationSchema)) },
      },
    },
    async (req) =>
      store.invitations(actor(req), groupParams.parse(req.params).id),
  );
  app.post(
    '/api/groups/:id/invitations',
    {
      schema: { params: json(groupParams), body: json(invitationInput) },
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (req, reply) => {
      const token = randomBytes(32).toString('base64url');
      const id = await store.createInvitation(
        actor(req),
        groupParams.parse(req.params).id,
        invitationInput.parse(req.body).email,
        hash(token),
      );
      reply.code(201);
      return { id, url: config.origin + '/join/' + token };
    },
  );
  const revokeParams = groupParams.extend({ invitationId: z.uuid() });
  app.post(
    '/api/groups/:id/invitations/:invitationId/revoke',
    { schema: { params: json(revokeParams) } },
    async (req) => {
      const p = revokeParams.parse(req.params);
      return {
        revoked: await store.revokeInvitation(actor(req), p.id, p.invitationId),
      };
    },
  );
  const removeParams = groupParams.extend({ userId: z.uuid() });
  app.delete(
    '/api/groups/:id/members/:userId',
    { schema: { params: json(removeParams) } },
    async (req) => {
      const p = removeParams.parse(req.params);
      await store.removeMember(actor(req), p.id, p.userId);
      return { ok: true };
    },
  );
  app.post(
    '/api/groups/:id/transfer',
    { schema: { params: json(groupParams), body: json(memberInput) } },
    async (req) => {
      await store.transfer(
        actor(req),
        groupParams.parse(req.params).id,
        memberInput.parse(req.body).userId,
      );
      return { ok: true };
    },
  );
  app.get(
    '/api/invitations/:token',
    {
      schema: {
        params: json(invitationParams),
        response: { 200: json(invitationPreviewSchema) },
      },
    },
    async (req) =>
      store.previewInvitation(
        actor(req),
        hash(invitationParams.parse(req.params).token),
      ),
  );
  app.post(
    '/api/invitations/:token/accept',
    { schema: { params: json(invitationParams) } },
    async (req) => ({
      id: await store.acceptInvitation(
        actor(req),
        hash(invitationParams.parse(req.params).token),
      ),
    }),
  );
}
