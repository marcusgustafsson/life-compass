import type { ComponentPropsWithRef } from 'react';
import styles from './controls.module.css';
export function Button({
  className = '',
  type = 'button',
  ...props
}: ComponentPropsWithRef<'button'>) {
  return (
    <button
      {...props}
      type={type}
      className={`${styles.button} ${className}`}
    />
  );
}
