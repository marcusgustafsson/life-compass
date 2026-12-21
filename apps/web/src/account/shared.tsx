import { returnPath } from '@kompass/contracts/accounts';
import { useState, type ReactNode } from 'react';
import { Button, StatusMessage } from '@kompass/design-system';
import { ApiError } from './api';
import { m } from './messages';
import styles from './pages.module.css';
export function Loading() {
  return <StatusMessage state="loading">{m.loading}</StatusMessage>;
}
export function ErrorNotice({
  error,
  invitation = false,
  retry,
}: {
  error: unknown;
  invitation?: boolean;
  retry?: () => void;
}) {
  let message: string = m.unavailable;
  if (error instanceof ApiError)
    message =
      error.status === 401
        ? m.expiredSession
        : error.status === 404
          ? invitation
            ? m.invalidInvitation
            : m.noAccess
          : error.status === 409
            ? m.ownerLeave
            : error.status === 400
              ? m.invalidInput
              : error.status === 403
                ? m.forbidden
                : error.status === 429
                  ? m.rateLimited
                  : m.unavailable;
  return (
    <div className={styles.notice}>
      <p role="alert">{message}</p>
      {error instanceof ApiError && error.status === 401 ? (
        <a
          href={
            '/account?returnTo=' +
            encodeURIComponent(
              returnPath.safeParse(location.pathname + location.search).success
                ? location.pathname + location.search
                : location.pathname,
            )
          }
        >
          {m.login}
        </a>
      ) : (
        <Button onClick={retry ?? (() => location.reload())}>
          {retry ? m.retry : m.reload}
        </Button>
      )}
    </div>
  );
}
export function ActionForm({
  children,
  label,
  action,
  secondary,
}: {
  children?: ReactNode;
  label: string;
  action: (data: FormData) => Promise<void>;
  secondary?: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  return (
    <form
      className={styles.form}
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        setPending(true);
        setError(undefined);
        try {
          await action(data);
        } catch (e) {
          setError(e);
        } finally {
          setPending(false);
        }
      }}
    >
      {children}
      <div className={styles.actions}>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {label}
        </Button>
        {secondary}
      </div>
      {pending && <p role="status">{m.working}</p>}
      {error !== undefined && <ErrorNotice error={error} />}
    </form>
  );
}
