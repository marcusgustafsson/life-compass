import { useId, type ComponentPropsWithRef } from 'react';
import styles from './field.module.css';
export function Select({
  label,
  hint,
  id,
  children,
  ...props
}: ComponentPropsWithRef<'select'> & { label: string; hint?: string }) {
  const generated = useId();
  const fieldId = id ?? generated;
  const described =
    [props['aria-describedby'], hint ? fieldId + '-hint' : null]
      .filter(Boolean)
      .join(' ') || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={fieldId}>{label}</label>
      {hint && (
        <p className={styles.hint} id={fieldId + '-hint'}>
          {hint}
        </p>
      )}
      <select {...props} id={fieldId} aria-describedby={described}>
        {children}
      </select>
    </div>
  );
}
