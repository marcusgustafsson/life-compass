import { f } from './food/messages';
import { useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { sv } from './messages/sv';
import styles from './shell.module.css';
import { Icon } from './ui/icon';
function navigate(event: MouseEvent<HTMLAnchorElement>) {
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  target?.focus();
}
export function Shell({
  children,
  accountMode = false,
  sectionLabel,
  currentPath = '/',
}: {
  children: ReactNode;
  accountMode?: boolean;
  sectionLabel?: string;
  currentPath?: string;
}) {
  const [open, setOpen] = useState(false);
  const workspace = currentPath.match(
    /^\/(?:overview|workspaces)\/([a-f0-9-]{36})(?:\/|$)/i,
  )?.[1];
  const inFood = /\/food(?:\/|$)/.test(currentPath);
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
          <span className={styles.mark}>
            <Icon name="compass" />
          </span>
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
            aria-current={currentPath === '/' ? 'page' : undefined}
            onClick={(event) => {
              navigate(event);
              setOpen(false);
            }}
          >
            <Icon name="home" />
            {sv.start}
          </a>
          <a
            href={accountMode ? '/#connection' : '#connection'}
            onClick={(event) => {
              navigate(event);
              setOpen(false);
            }}
          >
            <Icon name="connection" />
            {sv.connection}
          </a>
          <a
            href="/overview"
            aria-current={
              /^\/(overview|workspaces)(\/|$)/.test(currentPath) && !inFood
                ? 'page'
                : undefined
            }
          >
            <Icon name="overview" />
            {sv.overview}
          </a>
          <a
            href={workspace ? '/workspaces/' + workspace + '/food' : '/food'}
            aria-current={inFood ? 'page' : undefined}
          >
            <Icon name="food" />
            {f.title}
          </a>
          <a
            href="/groups"
            aria-current={
              /^\/(groups|account)(\/|$)/.test(currentPath) ? 'page' : undefined
            }
          >
            <Icon name="people" />
            {sv.account}
          </a>
        </nav>
        <p className={styles.sidebarNote}>{sv.footer}</p>
      </aside>
      <div className={styles.body}>
        {!accountMode && (
          <header className={styles.context}>
            <span>
              {sectionLabel ?? (accountMode ? sv.account : sv.noWorkspace)}
            </span>
          </header>
        )}
        <main id="main-content" tabIndex={-1} className={styles.content}>
          {children}
        </main>
        <footer className={styles.footer}>{sv.note}</footer>
      </div>
    </div>
  );
}
