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

  const iconUrl = `${import.meta.env.BASE_URL}icons/icon-192.png`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag,
          icon: iconUrl,
          badge: iconUrl,
        });
        return;
      }
    }

    new Notification(title, {
      body,
      tag,
      icon: iconUrl,
    });
  } catch {
    // Fallback cleanly to in-app alert banner when OS blocks background notifications
  }
}
