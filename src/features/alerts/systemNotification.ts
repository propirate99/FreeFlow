import type { LatLng } from '../../core/types';
import { buildAppleMapsUrl, buildGoogleMapsUrl } from '../routing/mapsHandoff';

export async function requestNotificationBarPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.requestPermission();
}

export interface PushNotificationOptions {
  title: string;
  body: string;
  tag: string;
  origin?: LatLng | null;
  reportLocation?: LatLng;
  bypassPolyline?: readonly LatLng[];
  urgent?: boolean;
}

export async function pushSystemNotificationBar({
  title,
  body,
  tag,
  origin,
  reportLocation,
  bypassPolyline = [],
  urgent = false,
}: PushNotificationOptions): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  const iconUrl = `${import.meta.env.BASE_URL}icons/icon-192.png`;
  const dest =
    bypassPolyline.length > 0
      ? bypassPolyline[bypassPolyline.length - 1]
      : reportLocation;

  const googleMapsUrl =
    origin && dest ? buildGoogleMapsUrl(origin, dest, bypassPolyline) : '';
  const appleMapsUrl =
    origin && dest ? buildAppleMapsUrl(origin, dest, bypassPolyline) : '';

  const appUrl = reportLocation
    ? `${import.meta.env.BASE_URL}?alertLat=${reportLocation.lat}&alertLng=${reportLocation.lng}`
    : import.meta.env.BASE_URL;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag,
          icon: iconUrl,
          badge: iconUrl,
          requireInteraction: urgent,
          data: { appUrl, googleMapsUrl, appleMapsUrl },
          actions:
            googleMapsUrl || appleMapsUrl
              ? [
                  { action: 'google-maps', title: 'Google Maps' },
                  { action: 'apple-maps', title: 'Apple Maps' },
                ]
              : undefined,
        } as NotificationOptions);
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
