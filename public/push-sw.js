/* global self, clients */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'FreeFlow Road Alert', body: event.data.text() };
  }

  const title = payload.title || 'FreeFlow Road Alert';
  const options = {
    body: payload.body || 'New verified road issue ahead. Tap to reroute.',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: payload.tag || `freeflow-alert-${Date.now()}`,
    renotify: true,
    requireInteraction: Boolean(payload.urgent),
    vibrate: [200, 100, 200],
    data: {
      appUrl: payload.appUrl || './',
      googleMapsUrl: payload.googleMapsUrl || '',
      appleMapsUrl: payload.appleMapsUrl || '',
    },
    actions: [
      { action: 'google-maps', title: 'Google Maps' },
      { action: 'apple-maps', title: 'Apple Maps' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};

  let targetUrl = data.appUrl || './';
  if (event.action === 'google-maps' && data.googleMapsUrl) {
    targetUrl = data.googleMapsUrl;
  } else if (event.action === 'apple-maps' && data.appleMapsUrl) {
    targetUrl = data.appleMapsUrl;
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      if (event.action === 'google-maps' || event.action === 'apple-maps') {
        return clients.openWindow(targetUrl);
      }

      for (const client of windowClients) {
        if ('focus' in client) {
          client.postMessage({ type: 'FREEFLOW_NOTIFICATION_CLICK', data });
          return client.focus();
        }
      }
      return clients.openWindow(targetUrl);
    }),
  );
});
