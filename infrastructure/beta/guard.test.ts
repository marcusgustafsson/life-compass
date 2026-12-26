import { expect, test } from 'vitest';
import { assertPreserved, type Evidence } from './guard';

const before: Evidence = {
  tasks: { columns: ['id', 'title'], digest: 'existing' },
};
test('permits additive changes but refuses lost or modified data without disclosing it', () => {
  expect(() =>
    assertPreserved(before, {
      ...before,
      handoffs: { columns: [], digest: 'new' },
    }),
  ).not.toThrow();
  for (const copy of [
    {},
    { tasks: { columns: ['id', 'title'], digest: 'private text' } },
    { tasks: { columns: ['id'], digest: 'existing' } },
  ]) {
    expect(() => assertPreserved(before, copy as Evidence)).toThrow(
      /^Record verification failed: tasks$/,
    );
  }
});
