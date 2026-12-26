// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { PushSetting, disablePush } from './push';
import { nm } from './messages';

const endpoint = 'https://web.push.apple.com/fictional-device';
const publicKey = 'B' + 'A'.repeat(86);
let current: { endpoint: string; unsubscribe: ReturnType<typeof vi.fn> } | null;
let reject: boolean;
const subscribe = vi.fn(async () => {
  current = { endpoint, unsubscribe: vi.fn(async () => (current = null)) };
  return current;
});
const register = vi.fn(async () => registration);
const registration = {
  pushManager: { getSubscription: async () => current, subscribe },
};
const fetched = vi.fn(async (url: string, init?: RequestInit) =>
  url === '/api/push'
    ? Response.json({ publicKey })
    : reject && init?.method === 'POST'
      ? Response.json({ code: 'UNAVAILABLE' }, { status: 503 })
      : Response.json({}),
);
function device(supported: boolean) {
  vi.stubGlobal('fetch', fetched);
  if (!supported) return;
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: 'default' });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      ready: Promise.resolve(registration),
      getRegistration: async () => registration,
    },
  });
}
beforeEach(() => {
  current = null;
  reject = false;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});
const mutations = () =>
  fetched.mock.calls
    .filter(([, init]) => init?.method)
    .map(([url, init]) => [
      init!.method,
      url,
      JSON.parse(String(init!.body)),
      (init!.headers as Record<string, string>)['x-csrf-token'],
    ]);
it('explains home-screen installation where notifications are unavailable', async () => {
  device(false);
  render(<PushSetting csrf="token" />);
  expect(await screen.findByText(nm.pushInstall)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
});
it('turns notifications on and off for this device after an explicit choice', async () => {
  device(true);
  render(<PushSetting csrf="token" />);
  expect(await screen.findByText(nm.pushOff)).toBeVisible();
  expect(subscribe).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: nm.pushEnable }));
  expect(await screen.findByText(nm.pushOn)).toBeVisible();
  expect(register).toHaveBeenCalledWith('/sw.js');
  const options = subscribe.mock.calls[0] as unknown as [
    { userVisibleOnly: boolean; applicationServerKey: Uint8Array },
  ];
  expect(options[0].userVisibleOnly).toBe(true);
  expect(options[0].applicationServerKey).toHaveLength(65);
  expect(mutations()).toEqual([
    ['POST', '/api/push/subscriptions', { endpoint }, 'token'],
  ]);
  const active = current!;
  fireEvent.click(screen.getByRole('button', { name: nm.pushDisable }));
  expect(await screen.findByText(nm.pushOff)).toBeVisible();
  expect(active.unsubscribe).toHaveBeenCalledOnce();
  expect(mutations()[1]).toEqual([
    'DELETE',
    '/api/push/subscriptions',
    { endpoint },
    'token',
  ]);
});
it('leaves the device unsubscribed and reports an error when the server does not save it', async () => {
  device(true);
  reject = true;
  render(<PushSetting csrf="token" />);
  fireEvent.click(await screen.findByRole('button', { name: nm.pushEnable }));
  expect(await screen.findByRole('alert')).toHaveTextContent(nm.pushError);
  expect(current).toBeNull();
  expect(screen.getByText(nm.pushOff)).toBeVisible();
});
it('removes this device at logout and does nothing without a subscription', async () => {
  device(true);
  await disablePush('token');
  expect(mutations()).toEqual([]);
  await subscribe();
  const active = current!;
  await disablePush('token');
  expect(mutations()).toEqual([
    ['DELETE', '/api/push/subscriptions', { endpoint }, 'token'],
  ]);
  expect(active.unsubscribe).toHaveBeenCalledOnce();
});
