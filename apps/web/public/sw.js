// Only shows that a reminder exists. The push carries no content, and this
// worker caches nothing, so no private data is kept on the device by it.
/* global self */
const title = 'Samtid';
const body = 'Du har en påminnelse.';
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      tag: 'reminder',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window' })
      .then((open) =>
        open[0] ? open[0].focus() : self.clients.openWindow('/'),
      ),
  );
});
