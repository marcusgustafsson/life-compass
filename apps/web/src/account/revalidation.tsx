import { useEffect, useRef, type ReactNode } from 'react';
import { ApiError } from './api';
import { Loading } from './shared';
import styles from './pages.module.css';
export const accessDenied = (error: unknown) =>
  error instanceof ApiError && [401, 403, 404].includes(error.status);
// Keep in-memory drafts mounted but inaccessible while permissions are rechecked.
// A real denial unmounts the subtree; actor/workspace keys discard changed scopes.
export function Revalidation({
  pending,
  error,
  children,
  fallback,
  reserveSpace = false,
}: {
  pending: boolean;
  error?: unknown;
  children: ReactNode;
  fallback?: ReactNode;
  reserveSpace?: boolean;
}) {
  const busy = pending || !!error,
    container = useRef<HTMLDivElement>(null),
    focus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (
      !busy &&
      focus.current?.isConnected &&
      (document.activeElement === document.body ||
        container.current?.contains(document.activeElement))
    )
      focus.current.focus({ preventScroll: true });
  }, [busy]);
  if (accessDenied(error)) return <>{fallback}</>;
  return (
    <>
      {busy && (fallback ?? <Loading />)}
      <div
        ref={container}
        hidden={busy && !reserveSpace}
        style={busy && reserveSpace ? { visibility: 'hidden' } : undefined}
        inert={busy}
        onFocusCapture={(e) => {
          focus.current = e.target as HTMLElement;
        }}
      >
        <div className={styles.page}>{children}</div>
      </div>
    </>
  );
}
