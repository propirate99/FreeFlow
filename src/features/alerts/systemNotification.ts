export async function requestNotificationBarPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.requestPermission();
}

export async function pushSystemNotificationBar({
  title,
  body,
  tag,
}: {
  title: string;
  body: string;
  tag: string;
}): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
        });
        return;
      }
    }

    new Notification(title, {
      body,
      tag,
      icon: '/icons/icon-192.png',
    });
  } catch {
    // Fallback cleanly to in-app alert banner when OS blocks background notifications
  }
}
