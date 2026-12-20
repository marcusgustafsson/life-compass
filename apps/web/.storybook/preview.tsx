import type { Preview } from '@storybook/react-vite';
import '@kompass/design-tokens/theme.css';
import './preview.css';
import { exampleMessages } from './stories/messages';
const preview: Preview = {
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    a11y: { test: 'error' },
  },
  decorators: [
    (Story) => (
      <main aria-label={exampleMessages.landmark}>
        <Story />
      </main>
    ),
  ],
};
export default preview;
