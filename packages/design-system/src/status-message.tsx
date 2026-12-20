import type { ReactNode } from 'react';
import styles from './controls.module.css';
export function StatusMessage({
  state,
  children,
}: {
  state: 'loading' | 'ready' | 'error';
  children: ReactNode;
}) {
  return (
    <p role="status" aria-live="polite" className={styles.status}>
      <span
        aria-hidden="true"
        className={styles.indicator}
        data-state={state}
      />
      {children}
    </p>
  );
}
