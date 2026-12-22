import type { Session } from '@kompass/contracts/accounts';
import {
  returnPath,
  developmentDemoAccount,
} from '@kompass/contracts/accounts';
import { Button, Field } from '@kompass/design-system';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { z } from 'zod';
import { api } from './api';
import { announceSessionChange } from './privacy';
import { m } from './messages';
import { ActionForm } from './shared';
import styles from './pages.module.css';
export function AccountPage({
  session,
  compact,
  changeDensity,
  refresh,
}: {
  session: Session;
  compact: boolean;
  changeDensity: (value: boolean) => void;
  refresh: () => Promise<unknown>;
}) {
  const [saved, setSaved] = useState(false);
  const params = new URLSearchParams(useLocation().search);
  const parsed = returnPath.safeParse(params.get('returnTo'));
  const next = parsed.success ? parsed.data : '/groups';
  return (
    <div className={styles.page}>
      <h1>{m.accountTitle}</h1>
      <p className={styles.lead}>{m.accountLead}</p>
      {params.has('error') && <p role="alert">{m.loginError}</p>}
      {params.get('demo') === '1' && session.mode === 'development' && (
        <section className={styles.card}>
          <h2>{m.demoTitle}</h2>
          <p>{m.demoNote}</p>
          <ActionForm
            label={m.demoOpen}
            action={async () => {
              const result = await api(
                '/api/development/accounts',
                z.object({ redirect: z.string() }),
                {
                  method: 'POST',
                  csrf: session.csrfToken,
                  body: { ...developmentDemoAccount, returnTo: '/overview' },
                },
              );
              announceSessionChange();
              location.assign(result.redirect);
            }}
          />
        </section>
      )}
      {session.user ? (
        <>
          <section className={styles.card}>
            <h2>{session.user.displayName}</h2>
            <p>{session.user.email}</p>
            <ActionForm
              label={m.saveName}
              action={async (data) => {
                setSaved(false);
                await api('/api/onboarding', z.object({ ok: z.boolean() }), {
                  method: 'POST',
                  csrf: session.csrfToken,
                  body: { displayName: data.get('displayName') },
                });
                await refresh();
                setSaved(true);
              }}
            >
              <Field
                label={m.name}
                name="displayName"
                key={session.user.displayName}
                required
                maxLength={80}
                defaultValue={session.user.displayName}
                onChange={() => setSaved(false)}
              />
            </ActionForm>
            {saved && <p role="status">{m.nameSaved}</p>}
            <a className={styles.link} href={next}>
              {m.groups}
            </a>
          </section>
          <section className={styles.card}>
            <h2>{m.privacy}</h2>
            <p>{m.personalNote}</p>
            <p>{m.privacyNote}</p>
            <Link
              className={styles.link}
              to={'/workspaces/' + session.user.personalWorkspaceId + '/shared'}
            >
              {m.privacy}
            </Link>
          </section>
          <section className={styles.card}>
            <h2>{m.preferences}</h2>
            <label className={styles.preference}>
              <input
                type="checkbox"
                checked={compact}
                onChange={(event) => changeDensity(event.target.checked)}
              />
              {m.compact}
            </label>
            <p className={styles.meta}>{m.device}</p>
          </section>
        </>
      ) : session.mode === 'disabled' ? (
        <p>{m.disabled}</p>
      ) : session.mode === 'development' ? (
        <section className={`${styles.card} ${styles.tinted}`}>
          <h2>{m.development}</h2>
          <p>{m.developmentNote}</p>
          <ActionForm
            label={m.continue}
            action={async (data) => {
              const result = await api(
                '/api/development/accounts',
                z.object({ redirect: z.string() }),
                {
                  method: 'POST',
                  csrf: session.csrfToken,
                  body: {
                    email: data.get('email'),
                    displayName: data.get('displayName'),
                    returnTo: next,
                  },
                },
              );
              announceSessionChange();
              location.assign(result.redirect);
            }}
          >
            <Field
              label={m.name}
              name="displayName"
              autoComplete="nickname"
              required
              maxLength={80}
            />
            <Field
              label={m.email}
              name="email"
              type="email"
              autoComplete="off"
              required
              maxLength={254}
              hint="alex@example.test"
            />
          </ActionForm>
        </section>
      ) : (
        <section className={styles.card}>
          <div className={styles.actions}>
            <a
              className={styles.link}
              href={
                '/auth/start?intent=signup&returnTo=' + encodeURIComponent(next)
              }
            >
              {m.signup}
            </a>
            <a
              className={styles.link}
              href={
                '/auth/start?intent=login&returnTo=' + encodeURIComponent(next)
              }
            >
              {m.login}
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
export function SignInRequired() {
  const location = useLocation(),
    fullPath = location.pathname + location.search;
  const path = returnPath.safeParse(fullPath).success
    ? fullPath
    : location.pathname;
  return (
    <div className={styles.page}>
      <h1>{m.required}</h1>
      <p>{m.requiredNote}</p>
      <a
        className={styles.link}
        href={'/account?returnTo=' + encodeURIComponent(path)}
      >
        {m.loginOrRegister}
      </a>
    </div>
  );
}
export function Onboarding({
  session,
  refresh,
}: {
  session: Session;
  refresh: () => Promise<unknown>;
}) {
  const save = async (name?: string) => {
    await api('/api/onboarding', z.object({ ok: z.boolean() }), {
      method: 'POST',
      csrf: session.csrfToken,
      body: name ? { displayName: name } : {},
    });
    await refresh();
  };
  return (
    <div className={styles.page}>
      <h1>{m.welcome}</h1>
      <p>{m.welcomeNote}</p>
      <ActionForm
        label={m.save}
        action={(data) => save(String(data.get('displayName')))}
      >
        <Field
          label={m.name}
          name="displayName"
          defaultValue={session.user!.displayName}
          required
          maxLength={80}
        />
      </ActionForm>
      <ActionForm label={m.skip} action={() => save()} />
    </div>
  );
}
export function IdentityBar({
  session,
  logout,
}: {
  session: Session;
  logout: () => Promise<void>;
}) {
  return (
    <div className={styles.identity}>
      <span className={styles.person}>
        <span className={styles.avatar} aria-hidden="true">
          {session.user!.displayName.slice(0, 1)}
        </span>
        <span>{session.user!.displayName}</span>
      </span>
      <ActionForm label={m.logout} action={logout} />
    </div>
  );
}
export function NotFound() {
  return (
    <div className={styles.page}>
      <h1>{m.missing}</h1>
      <Button onClick={() => location.assign('/groups')}>{m.groups}</Button>
    </div>
  );
}
