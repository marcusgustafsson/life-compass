import { useId, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, StatusMessage } from '@kompass/design-system';
import { exampleMessages as m } from './messages';
function RetryExample() {
  const headingId = useId();
  const [ready, setReady] = useState(false);
  return (
    <section aria-labelledby={headingId}>
      <h1 id={headingId}>{m.retryTitle}</h1>
      <p>{m.exampleNote}</p>
      <StatusMessage state={ready ? 'ready' : 'error'}>
        {ready ? m.ready : m.error}
      </StatusMessage>
      <Button onClick={() => setReady(true)}>
        {ready ? m.check : m.retry}
      </Button>
    </section>
  );
}
function EmptyExample() {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h1 id={headingId}>{m.emptyTitle}</h1>
      <p>{m.emptyBody}</p>
    </section>
  );
}
const meta = {
  title: 'Patterns/Feedback',
  parameters: {
    docs: {
      description: {
        component:
          'Compositions of existing components and semantic HTML, not new public components. These fixtures contain no household data and make no API requests. Use the system color-scheme preference to inspect the real light and dark tokens.',
      },
    },
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = {
  render: () => <EmptyExample />,
  parameters: {
    docs: {
      description: {
        story:
          'Empty is neutral, not a loading state or failure. Use a heading and explanatory text. Add an action only when the feature has a real next step. Static empty content does not need a live region or extra tab stop.',
      },
    },
  },
};
export const Retry: Story = {
  render: () => <RetryExample />,
  parameters: {
    docs: {
      description: {
        story:
          'Local synchronous error-to-ready demonstration. Tab then Enter or Space activates retry; the status changes and the same button retains focus. Real network failure, pending and recovery remain covered in the application tests.',
      },
    },
  },
};
