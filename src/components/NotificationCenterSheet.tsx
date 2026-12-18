import { useEffect, useState } from 'react';
import { useApp } from '../core/AppContext';
import {
  type AppNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from '../core/notificationsStore';
import type { LatLng } from '../core/types';
import {
  ensureWebPushSubscribed,
  isIosSafariNotInstalled,
} from '../features/alerts/webPush';

interface NotificationCenterSheetProps {
  open: boolean;
  onClose: () => void;
  onRerouteTo: (lat: number, lng: number, label: string) => void;
  userPosition?: LatLng | null;
  onPermissionChange?: (perm: NotificationPermission) => void;
}

export function NotificationCenterSheet({
  open,
  onClose,
  onRerouteTo,
  userPosition = null,
  onPermissionChange,
}: NotificationCenterSheetProps) {
  const { pushToast } = useApp();
  const [items, setItems] = useState<AppNotification[]>(getNotifications);
  const [pushBusy, setPushBusy] = useState(false);
  const [permState, setPermState] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );
  const iosNeedsHomeScreen = isIosSafariNotInstalled();

  useEffect(() => {
    return subscribeNotifications(() => {
      setItems(getNotifications());
    });
  }, []);

  useEffect(() => {
    if (open && typeof Notification !== 'undefined') {
      setPermState(Notification.permission);
    }
  }, [open]);

  if (!open) return null;

  const handleEnablePush = async () => {
    setPushBusy(true);
    const res = await ensureWebPushSubscribed(userPosition);
    const nextPerm =
      typeof Notification !== 'undefined' ? Notification.permission : 'denied';
    setPermState(nextPerm);
    onPermissionChange?.(nextPerm);
    setPushBusy(false);

    if (res.ok) {
      pushToast('Notification bar push alerts enabled!', 'success');
    } else {
      pushToast(res.reason ?? 'Could not enable push alerts.', 'info');
    }
  };

  const handleSelectItem = async (item: AppNotification) => {
    markNotificationRead(item.id);
    if (typeof item.lat === 'number' && typeof item.lng === 'number') {
      onRerouteTo(item.lat, item.lng, item.title);
      onClose();
      return;
    }
    if (item.promoCode) {
      try {
        await navigator.clipboard.writeText(item.promoCode);
        pushToast(`Promo code ${item.promoCode} copied!`, 'success');
      } catch {
        pushToast(`Promo code: ${item.promoCode}`, 'info');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Notification center"
      onClick={onClose}
    >
      <div
        className="glass-surface-elevated w-full max-w-md rounded-[30px] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-primary-ink text-base font-bold">
              Live Alerts & Offers
            </h2>
            <p className="text-secondary-ink text-[11px]">
              Nearby road hazards and corridor business deals
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {items.some((i) => !i.read) ? (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="glass-control min-h-[36px] rounded-full px-3 text-[11px] font-semibold text-sky-700"
              >
                Mark read
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="glass-control flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-slate-800"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Notification Bar & Companion Push Status */}
        <div className="glass-control mt-3 flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
          <div className="min-w-0">
            <p className="text-primary-ink font-semibold">
              {permState === 'granted'
                ? '📲 Phone Notification Bar Active'
                : iosNeedsHomeScreen
                  ? '📱 iPhone Home Screen Needed'
                  : permState === 'denied'
                    ? '🔕 OS Notifications Blocked'
                    : '📲 Background Road Alerts'}
            </p>
            <p className="text-secondary-ink text-[10.5px] leading-snug">
              {permState === 'granted'
                ? 'Receive live road alerts over Google & Apple Maps.'
                : iosNeedsHomeScreen
                  ? 'Tap Share ↑ → "Add to Home Screen" first on iPhone.'
                  : permState === 'denied'
                    ? 'Enable notifications in browser settings for background alerts.'
                    : 'Allow push alerts to warn you while driving.'}
            </p>
          </div>
          {permState !== 'granted' && permState !== 'denied' ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleEnablePush()}
              className="spring-press min-h-[36px] shrink-0 rounded-full bg-sky-600 px-3 text-[11px] font-bold text-white shadow-sm disabled:opacity-50"
            >
              {pushBusy ? 'Enabling…' : 'Enable Push'}
            </button>
          ) : (
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                permState === 'granted'
                  ? 'bg-emerald-500/15 text-emerald-800'
                  : 'bg-rose-500/15 text-rose-800'
              }`}
            >
              {permState === 'granted' ? 'ON' : 'BLOCKED'}
            </span>
          )}
        </div>

        <div className="mt-3 max-h-[50dvh] space-y-2 overflow-y-auto pr-0.5">
          {items.length === 0 ? (
            <div className="glass-control rounded-2xl p-5 text-center text-xs text-secondary-ink">
              No alerts yet. Nearby blockages within 1 km and local corridor offers appear here automatically.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleSelectItem(item)}
                className={`glass-control w-full rounded-2xl p-3 text-left transition ${
                  item.read ? 'opacity-75' : 'border-sky-400/60 bg-white/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-primary-ink truncate text-xs font-bold">
                    {item.title}
                  </span>
                  {!item.read ? (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-sky-600" />
                  ) : null}
                </div>
                <p className="text-secondary-ink mt-1 text-[11px] leading-snug">
                  {item.body}
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
