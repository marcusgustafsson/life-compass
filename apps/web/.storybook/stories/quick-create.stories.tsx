import type { Meta, StoryObj } from '@storybook/react-vite';
import { DestinationPicker } from '../../src/overview/quick-create';
const meta = {
  title: 'Patterns/Quick create',
  component: DestinationPicker,
  parameters: {
    docs: {
      description: {
        component:
          'Choose a destination before entering content. The selector has no default, distinguishes names that collide and names the audience. The dashboard then opens the editor for the chosen workspace.',
      },
    },
  },
  args: {
    choose: () => {},
    workspaces: [
      {
        kind: 'personal',
        id: '33333333-3333-4333-8333-333333333333',
        name: null,
        groupId: null,
        role: 'owner',
        memberCount: 1,
      },
      {
        kind: 'group',
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Hemma',
        groupId: '44444444-4444-4444-8444-444444444444',
        role: 'owner',
        memberCount: 2,
      },
      {
        kind: 'group',
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Hemma',
        groupId: '55555555-5555-4555-8555-555555555555',
        role: 'member',
        memberCount: 3,
      },
    ],
  },
} satisfies Meta<typeof DestinationPicker>;
export default meta;
export const Choose: StoryObj<typeof meta> = {};
