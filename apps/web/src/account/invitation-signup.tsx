import { useEffect, useRef, useState } from 'react';
import { Button, Field } from '@kompass/design-system';
import { emailAddress } from '@kompass/contracts/accounts';
import { m } from './messages';
import styles from './pages.module.css';

type Operation = 'SignUp' | 'ConfirmSignUp' | 'ResendConfirmationCode';
async function cognito(operation: Operation, payload: Record<string, unknown>) {
  const res = await fetch('https://cognito-idp.eu-north-1.amazonaws.com/', {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(12000),
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': 'AWSCognitoIdentityProviderService.' + operation,
    },
    body: JSON.stringify(payload),
  });
  const result = await res.json();
  if (!res.ok) {
    const type = String(result.__type).split('#').pop();
    switch (type) {
      case 'InvalidPasswordException':
        return m.passwordHint;
      case 'UsernameExistsException':
        return m.exists;
      case 'UserLambdaValidationException':
        return m.invalidInvitation;
      case 'ExpiredCodeException':
      case 'CodeMismatchException':
        return m.codeError;
      case 'TooManyRequestsException':
      case 'LimitExceededException':
        return m.rateLimited;
      case 'InvalidParameterException':
        return m.invalidInput;
      default:
        return m.unavailable;
    }
  }
  if (operation === 'SignUp' && result.UserConfirmed !== false)
    return m.unavailable;
}
export function InvitationSignup({
  token,
  clientId,
}: {
  token: string;
  clientId: string;
}) {
  const login =
    '/auth/start?intent=login&returnTo=' + encodeURIComponent('/join/' + token);
  const [email, setEmail] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resent, setResent] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (email) title.current?.focus();
  }, [email, confirmed]);
  async function submit(operation: Operation, data?: FormData) {
    if (busy) return;
    setBusy(true);
    setError('');
    setResent(false);
    try {
      const username = emailAddress.safeParse(email || data?.get('email'));
      if (!username.success) {
        setError(m.invalidInput);
        return;
      }
      const issue = await cognito(operation, {
        ClientId: clientId,
        Username: username.data,
        ...(operation === 'SignUp' && {
          Password: data?.get('password'),
          UserAttributes: [{ Name: 'email', Value: username.data }],
          ValidationData: [{ Name: 'invitation', Value: token }],
        }),
        ...(operation === 'ConfirmSignUp' && {
          ConfirmationCode: String(data?.get('code')).trim(),
        }),
      });
      if (issue) setError(issue);
      else if (operation === 'SignUp') setEmail(username.data);
      else if (operation === 'ConfirmSignUp') setConfirmed(true);
      else setResent(true);
    } catch {
      setError(m.unavailable);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} ref={title}>
        {confirmed ? m.verified : email ? m.verification : m.createFromInvite}
      </h1>
      <section className={styles.card}>
        <p>
          {confirmed
            ? m.verifiedNote
            : email
              ? m.verificationNote(email)
              : m.registerNote}
        </p>
        {!confirmed && (
          <form
            key={email}
            className={styles.form}
            method="post"
            onSubmit={(event) => {
              event.preventDefault();
              void submit(
                email ? 'ConfirmSignUp' : 'SignUp',
                new FormData(event.currentTarget),
              );
            }}
          >
            {email ? (
              <Field
                name="code"
                label={m.verificationCode}
                autoComplete="one-time-code"
                inputMode="numeric"
                required
                maxLength={8}
              />
            ) : (
              <>
                <Field
                  name="email"
                  label={m.emailAddress}
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                />
                <Field
                  name="password"
                  label={m.choosePassword}
                  hint={m.passwordHint}
                  type="password"
                  autoComplete="new-password"
                  minLength={14}
                  maxLength={256}
                  required
                />
              </>
            )}
            {error && <p role="alert">{error}</p>}
            {resent && <p role="status">{m.resent}</p>}
            <div className={styles.actions}>
              <Button type="submit" disabled={busy} aria-busy={busy}>
                {email ? m.verification : m.signup}
              </Button>
              {email && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void submit('ResendConfirmationCode')}
                >
                  {m.resend}
                </Button>
              )}
            </div>
          </form>
        )}
        <div className={styles.actions}>
          {!email && <span>{m.existing}</span>}
          <a className={styles.link} href={login}>
            {confirmed ? m.loginContinue : m.login}
          </a>
        </div>
      </section>
    </div>
  );
}
