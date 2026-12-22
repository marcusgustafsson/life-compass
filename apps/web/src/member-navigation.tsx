import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, matchPath } from 'react-router';
import { f } from './food/messages';
import { cm } from './calendar/messages';
import { wm } from './weekly/messages';
import { em } from './everyday/messages';
import { nm } from './reminders/messages';
import { rm } from './recurrence/messages';
import { gm } from './planning/goal-messages';
import { fm } from './finance/messages';
import { m } from './overview/messages';
import { sv } from './messages/sv';
import { Icon, type IconName } from './ui/icon';
import type { WorkspaceView } from './workspace-navigation';
import styles from './shell.module.css';

export function MemberNavigation({ view }: { view: WorkspaceView }) {
  const { pathname, search } = useLocation();
  const exercises = new URLSearchParams(search).get('exercises') === '1';
  const year =
    matchPath('/workspaces/:id/year/:year', pathname)?.params.year ??
    new Date().getFullYear();
  const base = view.destination
    ? '/workspaces/' + view.destination.id + '/'
    : undefined;
  const overview =
    view.context === 'all' || !base ? '/overview' : '/overview/' + view.context;
  const sections: { title: string; items: [string, string, IconName][] }[] = [
    {
      title: m.everyday,
      items: [
        ['week', wm.title, 'calendar'],
        ['calendar', cm.title, 'calendar'],
        ['tasks', em.tasks, 'tasks'],
        ['food', f.title, 'food'],
        ['projects', em.projects, 'project'],
        ['reminders', nm.title, 'bell'],
        ['recurrence', rm.title, 'repeat'],
      ],
    },
    {
      title: m.direction,
      items: [
        ['compass', sv.compass, 'compass'],
        ['compass?exercises=1', m.exerciseMenu, 'project'],
        ['wheel', sv.wheel, 'wheel'],
        ['year/' + year, sv.year, 'calendar'],
        ['goals', gm.title, 'goal'],
      ],
    },
    {
      title: sv.progress,
      items: [
        ['finance', fm.title, 'finance'],
        ['shared', sv.reflections, 'shared'],
      ],
    },
  ];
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
      {sections.map(
        ({ title, items }, index) =>
          (base || index === 0) && (
            <div key={title}>
              <h2>{title}</h2>
              {index === 0 && (
                <>
                  <NavLink end to={overview}>
                    <Icon name="overview" />
                    {sv.dashboard}
                  </NavLink>
                  {base && view.context === 'all' && (
                    <p className={styles.scope}>{sv.shortcuts}</p>
                  )}
                </>
              )}
              {base &&
                items.map(([path, label, icon]) =>
                  path.startsWith('compass') ? (
                    <Link
                      key={path}
                      to={base + path}
                      aria-current={
                        pathname === base + 'compass' &&
                        exercises === path.includes('?')
                          ? 'page'
                          : undefined
                      }
                    >
                      <Icon name={icon} />
                      {label}
                    </Link>
                  ) : (
                    <NavLink
                      key={path}
                      to={
                        path === 'food' && pathname === '/food'
                          ? '/food'
                          : base + path
                      }
                    >
                      <Icon name={icon} />
                      {label}
                    </NavLink>
                  ),
                )}
            </div>
          ),
      )}
      <div className={styles.account}>
        <NavLink to="/account">
          <Icon name="lock" />
          {sv.settings}
        </NavLink>
        <NavLink to="/groups">
          <Icon name="people" />
          {sv.membership}
        </NavLink>
        <div className={styles.utility}>
          <a href="/">{sv.start}</a>
          <a href="/#connection">{sv.connection}</a>
        </div>
      </div>
    </div>
  );
}
