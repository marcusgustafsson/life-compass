import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from '@kompass/design-system';
import { exampleMessages as m } from './messages';
const meta = {
  title: 'Components/Field',
  component: Field,
  args: { label: m.groupName, hint: m.groupHint },
  parameters: {
    docs: {
      description: {
        component:
          'Native labeled input with unique IDs, linked hint/error descriptions and visible focus. Validation messages are provided by the owning form; the component does not announce an error before validation. Defaults and errors remain readable in both themes and narrow viewports.',
      },
    },
  },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Error: Story = { args: { error: m.groupError } };
