import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusMessage } from '@kompass/design-system';
import { exampleMessages as m } from './messages';
const meta = {
  title: 'Components/Status Message',
  component: StatusMessage,
  args: { state: 'loading', children: m.loading },
  argTypes: {
    state: {
      control: 'select',
      options: ['loading', 'ready', 'error'],
      description: 'Visual status. Always provide meaningful text as children.',
    },
    children: {
      control: 'text',
      description:
        'Status text; must explain the state without depending on color.',
    },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Non-interactive polite live region. Loading, ready and error use semantic colors plus explicit text; the dot is decorative and hidden from assistive technology. Do not move focus into status text. Initial static content may not be announced by a screen reader; verify dynamic changes in the consuming feature. Empty content is a separate plain section, not an error status.',
      },
    },
  },
} satisfies Meta<typeof StatusMessage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Loading: Story = {};
export const Ready: Story = { args: { state: 'ready', children: m.ready } };
export const Error: Story = { args: { state: 'error', children: m.error } };
