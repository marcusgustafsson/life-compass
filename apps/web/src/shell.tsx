import { useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { sv } from './messages/sv';
import styles from './shell.module.css';
function navigate(event: MouseEvent<HTMLAnchorElement>) {
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  target?.focus();
}
export function Shell({
  children,
  accountMode = false,
  sectionLabel,
}: {
  children: ReactNode;
  accountMode?: boolean;
  sectionLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#main-content" onClick={navigate}>
        {sv.skip}
      </a>
      <aside
        className={styles.sidebar}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            setOpen(false);
            menu.current?.focus();
          }
        }}
      >
        <div className={styles.brand}>
          <span aria-hidden="true">✳</span>
          {sv.brand}
        </div>
        <button
          ref={menu}
          className={styles.menu}
          aria-expanded={open}
          aria-controls="primary-navigation"
          type="button"
          onClick={() => setOpen(!open)}
        >
          {sv.menu}
        </button>
        <nav
          id="primary-navigation"
          aria-label={sv.navigation}
          className={styles.navigation}
          data-open={open}
        >
          <a
            href={accountMode ? '/' : '#main-content'}
            onClick={(event) => {
              navigate(event);
              setOpen(false);
            }}
          >
            {sv.start}
          </a>
          <a
            href={accountMode ? '/#connection' : '#connection'}
            onClick={(event) => {
              navigate(event);
              setOpen(false);
            }}
          >
            {sv.connection}
          </a>
          <a href="/overview">{sv.overview}</a>
          <a href="/groups">{sv.account}</a>
        </nav>
        <p className={styles.sidebarNote}>{sv.footer}</p>
      </aside>
      <div className={styles.body}>
        <header className={styles.context}>
          <span>{sv.previewContext}</span>
          <span>
            {sectionLabel ?? (accountMode ? sv.account : sv.noWorkspace)}
          </span>
        </header>
        <main id="main-content" tabIndex={-1} className={styles.content}>
          {children}
        </main>
        <footer className={styles.footer}>{sv.note}</footer>
      </div>
    </div>
  );
}
