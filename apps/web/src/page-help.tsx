import {
  useId,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { matchPath } from 'react-router';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import { guides, helpLabels as t, type Guide } from './messages/help';
import { HelpSteps } from './help-steps';
import { GuideButton, TipsOption, useGuidance } from './intro';
import { intro } from './messages/intro';
import { Icon } from './ui/icon';
import css from './page-help.module.css';

const moduleGuides = {
  responsibilities: guides.responsibilities,
  family: guides.family,
  relationship: guides.relationship,
  tasks: guides.tasks,
  'projects/:projectId?': guides.projects,
  calendar: guides.calendar,
  'week/:week?': guides.week,
  reminders: guides.reminders,
  recurrence: guides.recurrence,
  food: guides.food,
  'food/week/:week?': guides.meals,
  'food/shopping/:week?': guides.shopping,
  'year/:year': guides.year,
  dreams: guides.dreams,
  'history/:year': guides.history,
  goals: guides.goals,
  finance: guides.finance,
  'finance/planning': guides.planning,
  'finance/scenarios': guides.scenarios,
};

export function helpFor(
  pathname: string,
  search: string,
  kind?: WorkspaceSummary['kind'],
): Guide | undefined {
  if (matchPath('/account', pathname)) return guides.account;
  if (matchPath('/groups', pathname)) return guides.groups;
  if (matchPath('/groups/:id', pathname)) return guides.members;
  if (matchPath('/join/:token', pathname)) return guides.join;
  if (matchPath('/overview', pathname)) return guides.combined;
  if (matchPath('/food', pathname)) return guides.food;
  if (!kind) return;
  if (matchPath('/overview/:id', pathname)) return guides.overview;
  const path = matchPath('/workspaces/:id/*', pathname)?.params['*'];
  if (!path) return;
  const params = new URLSearchParams(search);
  const group = kind === 'group';
  if (path === 'check-ins')
    return group ? guides.sharedWellbeing : guides.wellbeing;
  if (path === 'compass')
    return params.get('exercises') === '1' ? guides.exercises : guides.compass;
  if (path === 'shared') return group ? guides.groupShared : guides.shared;
  if (path === 'wheel') {
    if (!group) return guides.wheel;
    if (params.get('view') === 'partner') return guides.partner;
    if (params.get('view') === 'compare') return guides.compare;
    return guides.groupWheel;
  }
  return Object.entries(moduleGuides).find(([pattern]) =>
    matchPath(pattern, '/' + path),
  )?.[1];
}

type StartTarget = { firstStep?: RefObject<HTMLElement | null> | undefined };

export function PageHeading({
  firstStep,
  ...props
}: ComponentPropsWithRef<'h1'> & StartTarget) {
  const guide = useGuidance()?.guide;
  if (!guide) return <h1 {...props} />;
  return (
    <div className={css.heading}>
      <h1 {...props} />
      <PageHelp key={guide.title} guide={guide} firstStep={firstStep} />
    </div>
  );
}

export function PageHelp({ guide, firstStep }: { guide: Guide } & StartTarget) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const guidance = useGuidance();
  const button = useRef<HTMLButtonElement>(null);
  const overview = guide === guides.overview || guide === guides.combined;
  function showFirstStep() {
    const target = firstStep?.current;
    if (
      !target ||
      target.matches(':disabled') ||
      target.closest('[inert], [hidden]')
    )
      return;
    flushSync(() => setOpen(false));
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center' });
    target.classList.add(css.highlight!);
    target.addEventListener(
      'blur',
      () => target.classList.remove(css.highlight!),
      { once: true },
    );
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={css.toggle}
        aria-label={t.name(guide.title)}
        title={t.name(guide.title)}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
      >
        <Icon name="info" />
      </button>
      {guidance?.tips && !open && (
        <div role="note" aria-label={intro.note} className={css.hint}>
          <span>{guide.purpose}</span>
          <div>
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                button.current?.focus();
              }}
            >
              {intro.more}
            </button>
            <button
              type="button"
              onClick={() => {
                guidance.setTips(false);
                button.current?.focus();
              }}
            >
              {intro.hide}
            </button>
          </div>
        </div>
      )}
      <section
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            button.current?.focus();
          }
        }}
        className={css.panel}
        id={id}
        aria-label={guide.title}
        hidden={!open}
      >
        {open && (
          <>
            <p>{guide.purpose}</p>
            <HelpSteps guide={guide}>
              {firstStep && (
                <button
                  type="button"
                  className={css.showFirst}
                  onClick={showFirstStep}
                >
                  {t.showFirst} <Icon name="arrow" />
                </button>
              )}
            </HelpSteps>
            <div className={css.guideControls}>
              <TipsOption />
              {!overview && <GuideButton />}
            </div>
          </>
        )}
      </section>
    </>
  );
}
