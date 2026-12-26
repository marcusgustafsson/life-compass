import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Editor } from '../../src/check-ins/editor';

const meta = {
  title: 'Patterns/Check in',
  component: Editor,
  parameters: {
    docs: {
      description: {
        component:
          'Five voluntary steps. A mood and day are required. Optional energy and needs start unselected. The preview excludes the private note. The examples reset locally and never send answers.',
      },
    },
  },
  args: {
    today: '2026-12-23',
    recipients: [],
    busy: false,
    save: () => {},
    cancel: () => {},
  },
  render: function Example(props) {
    const [key, reset] = useState(0);
    const restart = () => reset(key + 1);
    return <Editor {...props} key={key} save={restart} cancel={restart} />;
  },
} satisfies Meta<typeof Editor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Private: Story = {};
export const WithRecipient: Story = {
  args: {
    recipients: [
      {
        groupId: 'demo',
        recipientId: 'sample',
        name: 'Sam',
        groupName: 'Hemma',
      },
    ],
  },
};
