import type { Meta, StoryObj } from '@storybook/react-vite';
import { Select } from '@kompass/design-system';
import { exampleMessages as m } from './messages';
const meta = {
  title: 'Components/Select',
  component: Select,
  args: {
    label: m.workspaceLabel,
    hint: m.workspaceHint,
    defaultValue: 'all',
    children: (
      <>
        <option value="all">{m.combinedWorkspace}</option>
        <option value="personal">{m.personalWorkspace}</option>
        <option value="group">{m.groupWorkspace}</option>
      </>
    ),
  },
  parameters: {
    docs: {
      description: {
        component:
          'Native select with a visible label, unique hint association and token-based focus. The decorative chevron is vertically centered inside the control. Forced colors use the native indicator. Use real authorized choices. The parent owns selection and async loading, and must never retain inaccessible content after a context change.',
      },
    },
  },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
