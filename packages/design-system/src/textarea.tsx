import { useId, type ComponentPropsWithRef } from 'react';
import styles from './field.module.css';
export function Textarea({
  label,
  hint,
  id,
  children,
  ...props
}: ComponentPropsWithRef<'textarea'> & { label: string; hint?: string }) {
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
      <textarea rows={4} {...props} id={fieldId} aria-describedby={described}>
        {children}
      </textarea>
    </div>
  );
}
