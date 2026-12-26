import { useEffect, useState } from 'react';
import { Button } from '@kompass/design-system';
import { pushConfig, pushResult } from '@kompass/contracts/push';
import { api } from '../account/api';
import { styles } from '../planning/shared';
import { nm } from './messages';

const url = '/api/push/subscriptions';
// On an iPhone this is true only inside the app added to the home screen.
const supported = () =>
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;
async function subscription() {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}
// Also runs at logout, so the next person on this device gets no notifications for this account.
export async function disablePush(csrf: string) {
  if (!supported()) return;
  const current = await subscription();
  if (!current) return;
  // The local unsubscribe is what counts: the server forgets a dead endpoint on its next attempt.
  await api(url, pushResult, {
    method: 'DELETE',
    csrf,
    body: { endpoint: current.endpoint },
  }).catch(() => {});
  await current.unsubscribe();
}
async function enablePush(csrf: string, publicKey: string) {
  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const created = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(
      atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')),
      (character) => character.charCodeAt(0),
    ),
  });
  try {
    await api(url, pushResult, {
      method: 'POST',
      csrf,
      body: { endpoint: created.endpoint },
    });
  } catch (error) {
    await created.unsubscribe();
    throw error;
  }
}
export function PushSetting({ csrf }: { csrf: string }) {
  const [publicKey, setPublicKey] = useState<string | null>(null),
    [on, setOn] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      const config = await api('/api/push', pushConfig, undefined, stop.signal);
      const active = supported() && !!(await subscription());
      if (stop.signal.aborted) return;
      setOn(active);
      setPublicKey(config.publicKey);
    })().catch(() => {});
    return () => stop.abort();
  }, []);
  // Hidden until the server is configured to send notifications.
  if (!publicKey) return null;
  const denied = supported() && Notification.permission === 'denied';
  async function change(key: string) {
    setBusy(true);
    setError(false);
    try {
      if (on) await disablePush(csrf);
      else await enablePush(csrf, key);
      setOn(!on);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="reminder-push" className={styles.card}>
      <h2 id="reminder-push">{nm.pushTitle}</h2>
      {supported() ? (
        <>
          <p>{on ? nm.pushOn : denied ? nm.pushDenied : nm.pushOff}</p>
          <p>{nm.pushHint}</p>
          {(on || !denied) && (
            <div className={styles.actions}>
              <Button disabled={busy} onClick={() => void change(publicKey)}>
                {on ? nm.pushDisable : nm.pushEnable}
              </Button>
            </div>
          )}
        </>
      ) : (
        <p>{nm.pushInstall}</p>
      )}
      {error && !denied && <p role="alert">{nm.pushError}</p>}
    </section>
  );
}
