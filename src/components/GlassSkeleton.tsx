import type { ReactNode } from 'react';

export function GlassCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="glass-surface rounded-3xl p-5"
          aria-hidden="true"
        >
          <div className="mb-4 flex items-center justify-between">
            <div className="glass-shimmer h-9 w-9 rounded-2xl" />
            <div className="glass-shimmer h-6 w-20 rounded-full" />
          </div>
          <div className="glass-shimmer mb-2.5 h-5 w-3/4 rounded-xl" />
          <div className="glass-shimmer mb-4 h-4 w-full rounded-xl" />
          <div className="flex gap-2">
            <div className="glass-shimmer h-7 w-24 rounded-full" />
            <div className="glass-shimmer h-7 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableRowSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="glass-control flex items-center gap-4 rounded-2xl px-4 py-3"
        >
          <div className="glass-shimmer h-11 w-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="glass-shimmer h-4 w-1/3 rounded-lg" />
            <div className="glass-shimmer h-3 w-1/2 rounded-lg" />
          </div>
          <div className="glass-shimmer hidden h-7 w-24 rounded-full sm:block" />
          <div className="glass-shimmer h-7 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="glass-surface flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
      <div className="glass-control mb-4 flex h-16 w-16 items-center justify-center rounded-full text-sky-600">
        {icon}
      </div>
      <h3 className="text-primary-ink text-lg font-semibold tracking-tight">{title}</h3>
      <p className="text-secondary-ink mt-1.5 max-w-sm text-sm leading-relaxed">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
