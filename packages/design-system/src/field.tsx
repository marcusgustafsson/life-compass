import { useId, type ComponentPropsWithRef } from 'react';
import styles from './field.module.css';
export function Field({
  label,
  hint,
  error,
  id,
  ...props
}: ComponentPropsWithRef<'input'> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  const described =
    [
      props['aria-describedby'],
      hint ? fieldId + '-hint' : null,
      error ? fieldId + '-error' : null,
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={fieldId}>{label}</label>
      {hint && (
        <p id={fieldId + '-hint'} className={styles.hint}>
          {hint}
        </p>
      )}
      <input
        {...props}
        id={fieldId}
        aria-describedby={described}
        aria-invalid={error ? true : props['aria-invalid']}
      />
      {error && (
        <p id={fieldId + '-error'} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
