import type { ReactNode } from 'react';
import { helpLabels as t, type Guide } from './messages/help';
import css from './page-help.module.css';

export function HelpSteps({
  guide,
  children,
}: {
  guide: Guide;
  children?: ReactNode;
}) {
  return (
    <div className={css.columns}>
      <div>
        <strong>{t.start}</strong>
        <p>{guide.start}</p>
        {children}
      </div>
      <div>
        <strong>{t.tip}</strong>
        <p>{guide.tip}</p>
      </div>
    </div>
  );
}
