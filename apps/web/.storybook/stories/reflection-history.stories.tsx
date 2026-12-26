import type { Meta, StoryObj } from '@storybook/react-vite';
import { RecordedReflection } from '../../src/direction/history';
const meta = {
  title: 'Patterns/Reflection history',
  component: RecordedReflection,
  parameters: {
    docs: {
      description: {
        component:
          'A saved period shows its original priorities. Missing observations remain absent. The same content is used for individual and paired readings.',
      },
    },
  },
  args: {
    item: {
      kind: 'quarterly',
      revision: 1,
      start: '2026-01-01',
      end: '2026-03-31',
      recordedAt: '2026-04-04T10:00:00Z',
      theme: 'Vårpromenader',
      quarter: 'Längre kvällar ute',
      priorities: null,
      conclusion: 'Vi tog oss tid.',
      nextSteps: 'Bjud med en vän.',
      needs: null,
      together: null,
    },
  },
} satisfies Meta<typeof RecordedReflection>;
export default meta;
export const Quarter: StoryObj<typeof meta> = {};
