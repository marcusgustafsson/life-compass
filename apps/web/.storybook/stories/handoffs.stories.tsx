import type { Meta, StoryObj } from '@storybook/react-vite';
import { HandoffTable } from '../../src/calendar/handoff-table';
const meta = {
  title: 'Patterns/Handoffs',
  component: HandoffTable,
  parameters: {
    docs: {
      description: {
        component:
          'One row per responsibility on wide screens, one row per day on phones. A deliberately unnecessary trip differs from an undecided one. Names and optional local times are explicit.',
      },
    },
  },
  args: {
    week: '2026-12-28',
    members: [{ id: 'alex' }, { id: 'bea' }],
    slots: [
      {
        date: '2026-12-28',
        kind: 'dropoff',
        assigneeId: 'alex',
        name: 'Alex',
        time: '07:45',
      },
      {
        date: '2026-12-28',
        kind: 'pickup',
        assigneeId: 'bea',
        name: 'Bea',
        time: '16:00',
      },
      {
        date: '2027-01-01',
        kind: 'pickup',
        assigneeId: null,
        name: null,
        time: null,
      },
    ],
  },
} satisfies Meta<typeof HandoffTable>;
export default meta;
export const SharedWeek: StoryObj<typeof meta> = {};
