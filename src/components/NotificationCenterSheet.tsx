import { useEffect, useState } from 'react';
import { useApp } from '../core/AppContext';
import {
  type AppNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from '../core/notificationsStore';

interface NotificationCenterSheetProps {
  open: boolean;
  onClose: () => void;
  onRerouteTo: (lat: number, lng: number, label: string) => void;
}

export function NotificationCenterSheet({
  open,
  onClose,
  onRerouteTo,
}: NotificationCenterSheetProps) {
  const { pushToast } = useApp();
  const [items, setItems] = useState<AppNotification[]>(getNotifications);

  useEffect(() => {
    return subscribeNotifications(() => {
      setItems(getNotifications());
    });
  }, []);

  if (!open) return null;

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

        <div className="mt-4 max-h-[55dvh] space-y-2 overflow-y-auto pr-0.5">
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
