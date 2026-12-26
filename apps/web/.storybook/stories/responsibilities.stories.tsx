import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Balance as HouseholdBalance } from '../../src/responsibilities/balance';
import { Editor } from '../../src/responsibilities/areas';
import {
  type Area,
  initial,
  applyChanges,
} from '../../src/responsibilities/model';
import css from '../../src/responsibilities/style.module.css';
function Example() {
  const [sample] = useState(initial);
  const [areas, change] = useState(sample.areas);
  const [selected, edit] = useState<Area>();
  return (
    <div className={css.container}>
      <HouseholdBalance
        areas={areas}
        edit={edit}
        past={sample.past}
        journal={sample.journal}
        person="alex"
      />
      {selected && (
        <Editor
          areas={areas}
          current={selected}
          close={() => edit(undefined)}
          save={(a) => {
            change(applyChanges(areas, [a]));
            edit(undefined);
          }}
        />
      )}
    </div>
  );
}
const meta = {
  title: 'Patterns/Responsibilities',
  component: Example,
  parameters: {
    docs: {
      description: {
        component:
          'Fictional household. Explore the independent role counts, time estimates and shared responses. Press a name to inspect its areas. Changes stay in this example.',
      },
    },
  },
} satisfies Meta<typeof Example>;
export default meta;
export const Balance: StoryObj<typeof meta> = {};
