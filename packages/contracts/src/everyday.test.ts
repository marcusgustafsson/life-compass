import { it, expect } from 'vitest';
import { returnPath } from './accounts';
const w = '00000000-0000-4000-8000-000000000001',
  id = '00000000-0000-4000-8000-000000000002';
it('preserves bounded project/goal task filters through sign-in without accepting arbitrary query or redirects', () => {
  for (const path of [
    '/workspaces/' + w + '/projects',
    '/workspaces/' + w + '/projects/' + id,
    '/workspaces/' + w + '/tasks',
    '/workspaces/' + w + '/tasks?project=' + id,
    '/workspaces/' + w + '/tasks?goal=' + id,
    '/workspaces/' + w + '/tasks?project=' + id + '&goal=' + w,
  ])
    expect(returnPath.safeParse(path).success, path).toBe(true);
  for (const suffix of [
    '?project=bad',
    '?next=https://example.com',
    '?goal=' + id + '&goal=' + w,
    '?goal=' + id + '&unknown=1',
  ])
    expect(
      returnPath.safeParse('/workspaces/' + w + '/tasks' + suffix).success,
    ).toBe(false);
  expect(
    returnPath.safeParse('//evil.test/workspaces/' + w + '/tasks').success,
  ).toBe(false);
});
