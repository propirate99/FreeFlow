import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type { LatLng } from '../../core/types';
import { getOrCreateAnonymousUserId } from './useLocationSharing';

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosSafariNotInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua);
  return isIos && isSafari && !isStandalone;
}

export async function ensureWebPushSubscribed(
  position?: LatLng | null,
): Promise<{ ok: boolean; reason?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, reason: 'Notifications not supported in this browser.' };
  }

  if (isIosSafariNotInstalled()) {
    return {
      ok: false,
      reason:
        'On iPhone, tap Share -> "Add to Home Screen" first to enable notification bar alerts.',
    };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return { ok: false, reason: 'Notification permission was denied.' };
  }

  if (!('serviceWorker' in navigator)) {
    return { ok: true };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    if (!VAPID_PUBLIC_KEY || !isSupabaseConfigured || !supabase) {
      // Foreground Service Worker notifications still work even without VAPID push keys
      return { ok: true };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const appServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const clientId = getOrCreateAnonymousUserId();
    const geom = position
      ? `SRID=4326;POINT(${position.lng} ${position.lat})`
      : null;

    await supabase.from('push_subscriptions').upsert({
      client_id: clientId,
      subscription: subscription.toJSON() as unknown as Record<string, unknown>,
      geom,
    });

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Push subscription failed.',
    };
  }
}

export async function saveWatchedRoute(
  polyline: readonly LatLng[],
  hours = 2,
): Promise<void> {
  if (!isSupabaseConfigured || !supabase || polyline.length < 2) return;

  const clientId = getOrCreateAnonymousUserId();
  const activeUntil = new Date(Date.now() + hours * 3_600_000).toISOString();

  await supabase.from('route_watches').upsert({
    client_id: clientId,
    polyline: polyline.map((p) => ({ lat: p.lat, lng: p.lng })),
    active_until: activeUntil,
  });
}
