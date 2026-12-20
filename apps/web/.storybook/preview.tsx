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
    (Story, context) => {
      const Wrapper = context.viewMode === 'docs' ? 'div' : 'main';
      return (
        <Wrapper
          className="kompassExample"
          role={context.viewMode === 'docs' ? 'group' : undefined}
          aria-label={exampleMessages.landmark}
          lang="sv"
        >
          <Story />
        </Wrapper>
      );
    },
  ],
};
export default preview;
