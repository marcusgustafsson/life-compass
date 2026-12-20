const channelName = 'kompass-session-changed';
export const accessChanged = 'kompass-access-changed';
export type PrivacyChange = 'login' | 'logout' | 'access';
export function announceSessionChange(kind: 'login' | 'logout' = 'login') {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(kind);
    channel.close();
  } else {
    try {
      localStorage.setItem(
        channelName,
        JSON.stringify({ kind, nonce: crypto.randomUUID() }),
      );
    } catch {
      /* Focus revalidation remains available when storage is disabled. */
    }
  }
}
export function listenForSessionChange(
  listener: (kind: PrivacyChange) => void,
) {
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(channelName)
      : null;
  if (channel)
    channel.onmessage = (event) => {
      if (event.data === 'login' || event.data === 'logout')
        listener(event.data);
    };
  const storage = (event: StorageEvent) => {
    if (event.key === channelName && event.newValue) {
      try {
        const kind = JSON.parse(event.newValue).kind;
        if (kind === 'login' || kind === 'logout') listener(kind);
      } catch {
        /* Ignore unrelated storage data. */
      }
    }
  };
  const access = () => listener('access');
  window.addEventListener('storage', storage);
  window.addEventListener(accessChanged, access);
  return () => {
    channel?.close();
    window.removeEventListener('storage', storage);
    window.removeEventListener(accessChanged, access);
  };
}
