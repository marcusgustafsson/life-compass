import './surface-focus.css';
import { f } from './food/messages';
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent,
} from 'react';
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
  navigation,
  selector,
  compact = false,
  currentPath = '/',
}: {
  children: ReactNode;
  accountMode?: boolean;
  navigation?: ReactNode;
  selector?: ReactNode;
  compact?: boolean;
  currentPath?: string;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [currentPath]);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    const reset = () => {
      if (
        mobile.matches &&
        document
          .getElementById('primary-navigation')
          ?.contains(document.activeElement)
      )
        menu.current?.focus();
      setOpen(false);
    };
    mobile.addEventListener('change', reset);
    return () => mobile.removeEventListener('change', reset);
  }, []);
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <div
      className={styles.shell}
      data-member={!!navigation}
      data-compact={compact}
      data-menu-open={open}
    >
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
          <img src="/samtid.svg" alt="" width="32" height="32" />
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
        {selector && (
          <div className={styles.switcher} onChange={() => setOpen(false)}>
            {selector}
          </div>
        )}
        <nav
          id="primary-navigation"
          aria-label={sv.navigation}
          className={styles.navigation}
          data-open={open}
          onBlur={(event) => {
            if (
              !event.relatedTarget &&
              !event.currentTarget.getClientRects().length
            )
              menu.current?.focus();
          }}
          onClick={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest('a') &&
              !event.ctrlKey &&
              !event.metaKey &&
              !event.shiftKey
            ) {
              if (navigation && open)
                document.getElementById('main-content')?.focus();
              setOpen(false);
            }
          }}
        >
          {navigation ?? (
            <>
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
                  currentPath.startsWith('/overview') ? 'page' : undefined
                }
              >
                <Icon name="overview" />
                {sv.overview}
              </a>
              <a
                href="/food"
                aria-current={currentPath === '/food' ? 'page' : undefined}
              >
                <Icon name="food" />
                {f.title}
              </a>
              <a
                href="/groups"
                aria-current={
                  /^\/(groups|account)(\/|$)/.test(currentPath)
                    ? 'page'
                    : undefined
                }
              >
                <Icon name="people" />
                {sv.account}
              </a>
            </>
          )}
        </nav>
        {!navigation && <p className={styles.sidebarNote}>{sv.footer}</p>}
      </aside>
      <div className={styles.body}>
        {!accountMode && (
          <header className={styles.context}>
            <span>{sv.noWorkspace}</span>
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
