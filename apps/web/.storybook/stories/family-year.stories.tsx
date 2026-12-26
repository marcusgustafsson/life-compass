import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { YearWheel } from '../../src/planning/year-wheel';
const meta = {
  title: 'Patterns/Family year',
  component: YearWheel,
  parameters: {
    docs: {
      description: {
        component:
          'Each month keeps the milestone count and announces a separate count of family occasions. A holiday crossing a month boundary appears in both months. No memory or project details enter this projection.',
      },
    },
  },
  args: {
    rows: [],
    month: 7,
    select: () => {},
    year: 2027,
    familyEvents: [
      {
        eventId: 'holiday',
        kind: 'holiday',
        title: 'Sommar vid sjön',
        startDate: '2027-07-30',
        lastDate: '2027-08-03',
      },
    ],
  },
  render: function Example(props) {
    const [month, select] = useState(props.month);
    return <YearWheel {...props} month={month} select={select} />;
  },
} satisfies Meta<typeof YearWheel>;
export default meta;
export const Holiday: StoryObj<typeof meta> = {};
