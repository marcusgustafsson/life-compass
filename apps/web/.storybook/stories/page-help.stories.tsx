import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef } from 'react';
import { Field } from '@kompass/design-system';
import { em } from '../../src/everyday/messages';
import { GuidanceProvider, GuideButton } from '../../src/intro';
import { PageHeading, PageHelp } from '../../src/page-help';
import { guides } from '../../src/messages/help';

const meta = {
  title: 'Patterns/Page help',
  component: PageHelp,
  render: ({ guide }) => (
    <GuidanceProvider group={guide === guides.groupWheel} guide={guide}>
      {guide === guides.combined && <GuideButton compact />}
      <PageHeading>{guide.title}</PageHeading>
    </GuidanceProvider>
  ),
  parameters: {
    docs: {
      description: {
        component:
          'Show a short explanation, a first step and a practical tip for the active page. Enter or Space toggles the disclosure. Escape closes it and restores focus. The six-step guide opens a native dialog. Expand a destination inside its chapter to read the same first step and tip. An information button beside the page heading opens the matching explanation. Category question marks open the relevant chapter. Reading help preserves drafts and does not navigate. Optional page tips last for the current signed-in page session.',
      },
    },
  },
} satisfies Meta<typeof PageHelp>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Personal: Story = { args: { guide: guides.wheel } };
export const Group: Story = { args: { guide: guides.groupWheel } };

export const Overview: Story = { args: { guide: guides.combined } };

export const FirstStep: Story = {
  args: { guide: guides.tasks },
  parameters: {
    docs: {
      description: {
        story:
          'Open the information panel, then choose the first step to focus the task field. The shortcut leaves the draft unchanged and never submits the form.',
      },
    },
  },
  render: function TaskExample({ guide }) {
    const target = useRef<HTMLInputElement>(null);
    return (
      <GuidanceProvider guide={guide}>
        <PageHeading firstStep={target}>{guide.title}</PageHeading>
        <Field label={em.capture} ref={target} />
      </GuidanceProvider>
    );
  },
};
