import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@kompass/design-system';
import { exampleMessages as m } from './messages';
function ActivationExample(args: ComponentProps<typeof Button>) {
  const [count, setCount] = useState(0);
  return (
    <>
      <Button {...args} onClick={() => setCount((value) => value + 1)} />
      <p role="status" aria-live="polite">
        {m.activations} {count}
      </p>
    </>
  );
}
const meta = {
  title: 'Components/Button',
  component: Button,
  render: (args) => <ActivationExample {...args} />,
  args: { children: m.activate },
  argTypes: {
    children: {
      control: 'text',
      description: 'Visible Swedish action label; keep it descriptive.',
    },
    disabled: {
      control: 'boolean',
      description: 'Native disabled state; removed from keyboard tab order.',
    },
    type: {
      control: 'select',
      options: ['button', 'submit', 'reset'],
      description: 'Defaults to button to avoid accidental form submission.',
    },
    onClick: { control: false, table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Native button with semantic theme tokens. Supports native props and ref. Tab focuses enabled buttons; Enter and Space activate them. Focus is visibly outlined and stays on the button after activation. Pending is composed with disabled and aria-busy; the caller owns async state. The local counter makes activation observable without network requests.',
      },
    },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = {
  args: { children: m.disabled, disabled: true },
  parameters: {
    docs: {
      description: {
        story:
          'Unavailable actions do not activate and are skipped by Tab. Provide a reason in the surrounding feature when needed.',
      },
    },
  },
};
export const Pending: Story = {
  args: { children: m.pending, disabled: true, 'aria-busy': true },
  parameters: {
    docs: {
      description: {
        story:
          'A pending action prevents duplicate activation. Pair it with a live status message and restore focus after the operation, as the application readiness flow does.',
      },
    },
  },
};
