import type { Meta, StoryObj } from '@storybook/react-vite';
import { Textarea } from '@kompass/design-system';
import { exampleMessages as m } from './messages';
const meta = {
  title: 'Components/Textarea',
  component: Textarea,
  args: { label: m.reflection, hint: m.reflectionHint },
  parameters: {
    docs: {
      description: {
        component:
          'Native multiline input with a visible label, unique hint association, optional length bound and token-based focus. Form owners preserve drafts on failed saves.',
      },
    },
  },
} satisfies Meta<typeof Textarea>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
