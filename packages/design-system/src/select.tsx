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
  const dropdown = !props.multiple && (props.size ?? 0) <= 1;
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
      <div className={styles.select}>
        <select {...props} id={fieldId} aria-describedby={described}>
          {children}
        </select>
        {dropdown && (
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 16 16"
            fill="none"
          >
            <path
              d="m3 5.5 5 5 5-5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
}
