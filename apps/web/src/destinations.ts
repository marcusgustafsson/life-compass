import { d } from './direction/messages';
import { family } from './family/messages';
import { r } from './planning/reflection-messages';
import { t } from './check-ins/messages';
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
import type { Topic } from './messages/intro';
import type { IconName } from './ui/icon';

type Section = {
  topic: Exclude<Topic, 'workspace'>;
  title: string;
  links: [path: string, label: string, icon: IconName][];
};

export function workspaceSections(year: string): Section[] {
  return [
    {
      topic: 'together',
      title: m.togetherSection,
      links: [
        ['relationship', r.title, 'heart'],
        ['check-ins', t.title, 'heart'],
        ['compass', sv.compass, 'compass'],
        ['wheel', sv.wheel, 'wheel'],
        ['family', family.title, 'home'],
        ['compass?exercises=1', m.exerciseMenu, 'project'],
      ],
    },
    {
      topic: 'direction',
      title: m.direction,
      links: [
        ['year/' + year, sv.year, 'calendar'],
        ['dreams', d.dreams, 'compass'],
        ['goals', gm.title, 'goal'],
        ['finance', fm.title, 'finance'],
      ],
    },
    {
      topic: 'everyday',
      title: m.everyday,
      links: [
        ['week', wm.title, 'calendar'],
        ['calendar', cm.title, 'calendar'],
        ['projects', em.projects, 'project'],
        ['tasks', sv.tasksAndLists, 'tasks'],
        ['food', f.title, 'food'],
        ['recurrence', rm.title, 'repeat'],
      ],
    },
    {
      topic: 'progress',
      title: sv.progress,
      links: [
        ['history/' + year, d.history, 'calendar'],
        ['shared', m.shared, 'shared'],
      ],
    },
    {
      topic: 'settings',
      title: sv.settings,
      links: [['reminders', nm.title, 'bell']],
    },
  ];
}
