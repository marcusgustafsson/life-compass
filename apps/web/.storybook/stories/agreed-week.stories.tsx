import type { Meta, StoryObj } from '@storybook/react-vite';
import { AgreedPlan } from '../../src/weekly/agreement';

const meta = {
  title: 'Patterns/Agreed week',
  component: AgreedPlan,
  parameters: {
    docs: {
      description: {
        component:
          'The same accessible, read-only view renders the group preview and each confirmed revision. Only agreed text and scheduling facts are included. Empty dinner dates are grouped. An earlier shopping date still belongs to the selected menu.',
      },
    },
  },
  args: {
    plan: {
      schemaVersion: 1,
      week: '2026-12-14',
      timeZone: 'Europe/Stockholm',
      notes: { together: 'Fredag efter middagen', needs: 'En lugn kväll' },
      priorities: ['En kväll för oss'],
      focus: '',
      recovery: 'Promenad',
      events: [
        { title: 'Vinterutflykt', start: '2026-12-18', end: '2026-12-18' },
      ],
      tasks: [
        {
          title: 'Packa matsäck',
          plannedDate: '2026-12-17',
          assigneeName: 'Alex',
          status: 'planned',
        },
      ],
      dinners: [
        { title: 'Tomatsoppa', kind: 'recipe', servings: 3 },
        null,
        null,
        null,
        null,
        null,
        null,
      ],
      groceries: [
        { name: 'Tomater', amount: '300', unit: 'g', status: 'open' },
      ],
      trip: {
        title: 'Handla mat',
        assigneeName: 'Sam',
        plannedDate: '2026-12-13',
        archived: false,
        status: 'planned',
      },
    },
  },
} satisfies Meta<typeof AgreedPlan>;
export default meta;
export const Shared: StoryObj<typeof meta> = {};
