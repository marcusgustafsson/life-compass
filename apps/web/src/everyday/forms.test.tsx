// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, it, expect, vi } from 'vitest';
import {
  everydayView,
  projectSchema,
  taskSchema,
  projectInput,
  taskInput,
  type TaskInput,
} from '@kompass/contracts/everyday';
import { TaskForm } from './forms';
import { goalSchema } from '@kompass/contracts/annual';
afterEach(cleanup);
const id = '00000000-0000-4000-8000-000000000001';
const w = '00000000-0000-4000-8000-000000000002';
const project = projectSchema.parse({
  ...projectInput.parse({ title: 'Vårt projekt' }),
  id,
  workspaceId: w,
  title: 'Vårt projekt',
  archived: false,
  version: 1,
  assigneeName: null,
});
const task = taskSchema.parse({
  ...taskInput.parse({ title: 'Vår uppgift' }),
  id,
  workspaceId: w,
  title: 'Vår uppgift',
  archived: false,
  version: 1,
  assigneeName: null,
  completedAt: null,
});
const data = everydayView.parse({
  tasks: [],
  projects: [project],
  goals: [],
  areas: [],
  milestones: [],
  assignees: [{ id, name: 'Bea' }],
  templates: [],
  projectProgress: [],
  asOf: '2026-12-21',
  timeZone: 'Europe/Stockholm',
});
for (const kind of ['project', 'assignee', 'parent'] as const)
  it(
    'preserves an unavailable drafted ' +
      kind +
      ' and requires an explicit new choice',
    async () => {
      const user = userEvent.setup(),
        save = vi.fn(async (_input: TaskInput) => {});
      const initial = { ...data, tasks: [task] };
      const props = {
        draft: { task: null },
        data: initial,
        save,
        reload: async () => {},
        cancel: () => {},
      };
      const { rerender } = render(<TaskForm {...props} />);
      await user.type(screen.getByLabelText('Uppgiftens namn'), 'Mitt utkast');
      const label =
        kind === 'project'
          ? 'Projekt'
          : kind === 'assignee'
            ? 'Ansvarig'
            : 'Överordnad uppgift';
      await user.selectOptions(
        screen.getByLabelText(label, { exact: true }),
        id,
      );
      const changed =
        kind === 'project'
          ? { ...initial, projects: [{ ...project, archived: true }] }
          : kind === 'assignee'
            ? { ...initial, assignees: [] }
            : { ...initial, tasks: [{ ...task, parentId: w }] };
      rerender(<TaskForm {...props} data={changed} />);
      const select = screen.getByLabelText(label, { exact: true });
      expect(select).toHaveValue(id);
      expect(select).toBeInvalid();
      await user.click(screen.getByRole('button', { name: 'Spara uppgift' }));
      expect(save).not.toHaveBeenCalled();
      await user.selectOptions(select, '');
      expect(select).toBeValid();
      await user.click(screen.getByRole('button', { name: 'Spara uppgift' }));
      expect(save).toHaveBeenCalledOnce();
      expect(save.mock.calls[0]?.[0]).toMatchObject({
        title: 'Mitt utkast',
        [kind === 'project'
          ? 'projectId'
          : kind === 'assignee'
            ? 'assigneeId'
            : 'parentId']: null,
      });
    },
  );
it('starts a new child without archived inherited project links', () => {
  render(
    <TaskForm
      draft={{ task: null, projectId: id }}
      data={{ ...data, projects: [{ ...project, archived: true }] }}
      save={async () => {}}
      reload={async () => {}}
      cancel={() => {}}
    />,
  );
  expect(screen.getByLabelText('Projekt', { exact: true })).toHaveValue('');
});

it('does not inherit an archived goal into a new child', () => {
  const goal = goalSchema.parse({
    id,
    workspaceId: w,
    type: 'qualitative',
    title: 'Äldre mål',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'planned',
    baseline: null,
    current: null,
    target: null,
    unit: '',
    archived: true,
    version: 1,
    progress: { percent: null },
  });
  render(
    <TaskForm
      draft={{ task: null, goalId: id }}
      data={{ ...data, goals: [goal] }}
      save={async () => {}}
      reload={async () => {}}
      cancel={() => {}}
    />,
  );
  expect(screen.getByLabelText('Mål', { exact: true })).toHaveValue('');
});
