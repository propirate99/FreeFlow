import { useApp } from '../core/AppContext';

export function ToastViewport() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 top-4 z-[60] flex max-w-sm flex-col gap-2"
      style={{ top: 'max(1rem, env(safe-area-inset-top))' }}
    >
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
