// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { Editor } from './editor';
afterEach(cleanup);
it('supports a private check-in without providing energy, needs, notes or a recipient', () => {
  const save = vi.fn();
  render(
    <Editor
      today="2026-12-23"
      recipients={[]}
      save={save}
      cancel={() => {}}
      busy={false}
    />,
  );
  const next = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Nästa' }));
  expect(screen.getByRole('button', { name: 'Nästa' })).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Okej'));
  next();
  next();
  next();
  next();
  expect(screen.getByLabelText('Behåll för mig själv')).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Spara privat' }));
  expect(save).toHaveBeenCalledWith({
    action: 'create',
    day: '2026-12-23',
    mood: 'okay',
    energy: null,
    needs: [],
    note: '',
    share: null,
  });
});

it('distinguishes matches even when short IDs collide, shows a preview before sharing and never sends the private note again', () => {
  const save = vi.fn();
  const groupId = '11111111-2222-4333-8444-555555555555';
  const recipients = ['000000000001', '000000000002'].map((suffix) => ({
    name: 'Sam',
    groupName: 'Hemma',
    recipientId: '11111111-2222-4333-8444-' + suffix,
    groupId,
  }));
  render(
    <Editor
      today="2026-12-23"
      entry={{
        id: 'example',
        day: '2026-12-20',
        mood: 'good',
        needs: ['rest'],
        energy: 3,
        note: 'Min hemlighet',
        version: 4,
        share: null,
      }}
      shareOnly
      recipients={recipients}
      busy={false}
      save={save}
      cancel={() => {}}
    />,
  );
  const names = screen.getAllByRole('option').map((el) => el.textContent);
  expect.soft(new Set(names).size).toBe(3);
  const recipientId = recipients[1]!.recipientId;
  fireEvent.change(screen.getByLabelText('Mottagare'), {
    target: { value: groupId + '/' + recipientId },
  });
  expect(
    screen.getByRole('region', { name: 'Det här delas' }),
  ).toHaveTextContent('Mottagare · Sam');
  expect(screen.queryByText('Min hemlighet')).toBeNull();
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Bekräfta delning' }));
  expect(save).toHaveBeenCalledWith({
    action: 'share',
    id: 'example',
    expectedVersion: 4,
    share: { groupId, recipientId },
  });
});
