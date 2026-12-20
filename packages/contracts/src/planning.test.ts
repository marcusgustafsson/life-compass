import { it, expect } from 'vitest';
import { returnPath } from './accounts';
it('preserves bounded planning deep links without permitting external or arbitrary redirects', () => {
  for (const section of ['compass', 'wheel', 'shared'])
    expect(
      returnPath.safeParse(
        '/workspaces/00000000-0000-4000-8000-000000000001/' + section,
      ).success,
    ).toBe(true);
  for (const path of [
    '//evil.test/workspaces/x/compass',
    '/workspaces/00000000-0000-4000-8000-000000000001/other',
    '/workspaces/00000000-0000-4000-8000-000000000001/compass?next=https://evil.test',
  ])
    expect(returnPath.safeParse(path).success).toBe(false);
});
