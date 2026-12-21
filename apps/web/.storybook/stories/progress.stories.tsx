import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProgressRing } from '../../src/visuals/progress';
const meta = {
  title: 'Components/ProgressRing',
  component: ProgressRing,
  args: { label: 'Läsa tolv böcker', percent: 58.3 },
  parameters: {
    docs: {
      description: {
        component:
          'Read-only server-supplied progress. The exact percentage remains visible and named. Null is an em dash, never zero; qualitative goals retain their separate status. This is not an aggregate life score. No animation or keyboard interaction. Uses the same forced-color-safe SVG and tokens as the workspace overview.',
      },
    },
  },
} satisfies Meta<typeof ProgressRing>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Measured: Story = {};
export const Unknown: Story = {
  args: { label: 'Lugnare vardagskvällar', percent: null },
};
export const Zero: Story = { args: { percent: 0 } };
