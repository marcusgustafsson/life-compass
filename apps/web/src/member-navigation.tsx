import { m as responsibilities } from './responsibilities/copy';
import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, matchPath, parsePath } from 'react-router';
import { workspaceSections } from './destinations';
import { sv } from './messages/sv';
import { GuideButton } from './intro';
import { Icon, type IconName } from './ui/icon';
import type { WorkspaceView } from './workspace-navigation';
import styles from './shell.module.css';

export function MemberNavigation({ view }: { view: WorkspaceView }) {
  const { pathname, search } = useLocation();
  const exercises = new URLSearchParams(search).get('exercises') === '1';
  const year =
    matchPath('/workspaces/:id/year/:year', pathname)?.params.year ??
    matchPath('/workspaces/:id/history/:year', pathname)?.params.year ??
    new Date().getFullYear();
  const base = view.destination
    ? '/workspaces/' + view.destination.id + '/'
    : undefined;
  const overview =
    view.context === 'all' || !base ? '/overview' : '/overview/' + view.context;
  const sections = workspaceSections(String(year));
  function destination(to: string, label: string, icon: IconName) {
    const target = parsePath(to);
    const content = (
      <>
        <Icon name={icon} />
        {label}
      </>
    );
    return target.pathname === base + 'compass' ? (
      <Link
        key={to}
        to={to}
        aria-current={
          pathname === target.pathname && exercises === !!target.search
            ? 'page'
            : undefined
        }
      >
        {content}
      </Link>
    ) : (
      <NavLink
        data-wide={
          icon === 'heart' ||
          icon === 'tasks' ||
          icon === 'shared' ||
          icon === 'people' ||
          undefined
        }
        key={to}
        end={to === overview}
        to={to}
      >
        {content}
      </NavLink>
    );
  }
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = container.current?.closest('aside');
    if (!rail) return;
    const reveal = () => {
      if (rail.scrollHeight <= rail.clientHeight) return;
      const link = rail.querySelector<HTMLElement>('[aria-current="page"]');
      if (!link || rail.contains(document.activeElement)) return;
      const bounds = link.getBoundingClientRect();
      const frame = rail.getBoundingClientRect();
      if (bounds.top < frame.top || bounds.bottom > frame.bottom)
        rail.scrollTop += bounds.top - frame.top - rail.clientHeight / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [pathname, base, exercises]);
  return (
    <div ref={container} className={styles.groups}>
      <div>
        <h2 className={styles.overviewLink}>
          {destination(overview, sv.dashboard, 'overview')}
        </h2>
        {base && view.context === 'all' && (
          <p className={styles.scope}>{sv.shortcuts}</p>
        )}
      </div>
      {sections.map(({ title, links, topic }) => {
        const settings = topic === 'settings';
        if (!base && !settings) return null;
        return (
          <div className={styles.section} key={topic}>
            <div className={styles.sectionTitle}>
              <h2>{title}</h2>
              <GuideButton topic={topic} label={title} />
            </div>
            {settings && (
              <>
                {destination('/account', sv.profile, 'lock')}
                {destination('/groups', sv.membership, 'people')}
              </>
            )}
            {base &&
              links.map(([path, label, icon]) =>
                destination(
                  path === 'food' && pathname === '/food'
                    ? '/food'
                    : base + path,
                  label,
                  icon,
                ),
              )}
            {base &&
              topic === 'everyday' &&
              view.destination?.kind === 'group' &&
              destination(
                base + 'responsibilities',
                responsibilities.title,
                'people',
              )}
          </div>
        );
      })}
      <div className={styles.utility}>
        <a href="/">{sv.start}</a>
        <a href="/#connection">{sv.connection}</a>
      </div>
    </div>
  );
}
