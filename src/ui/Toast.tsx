import { useEffect, useState } from 'react';
import { useApp } from '../core/AppContext';
import { eventBus } from '../core/eventBus';

interface ToastState {
  message: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}

export function Toast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = eventBus.on('toast:show', (payload) => {
      setToast({ message: payload.message, kind: payload.kind ?? 'info' });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 4000);
    });

    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!toast) return null;

  return (
    <div className={`ff-toast ff-toast--${toast.kind}`} role="status">
      {toast.message}
    </div>
  );
}

export function ToastViewport() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-4 top-4 z-[60] flex max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <button
          key={toast.id}
          type="button"
          onClick={() => dismissToast(toast.id)}
          className={`glass-surface-elevated rounded-2xl px-4 py-3 text-left text-xs font-semibold shadow-xl ${
            toast.tone === 'error'
              ? 'border-rose-300 text-rose-800'
              : toast.tone === 'success'
                ? 'border-emerald-300 text-emerald-800'
                : 'text-primary-ink'
          }`}
        >
          {toast.message}
        </button>
      ))}
    </div>
  );
}
