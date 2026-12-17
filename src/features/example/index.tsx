import { useEffect, useState } from 'react';
import { eventBus } from '../../core/eventBus';
import { registerFeature } from '../../core/registry';
import type { Report } from '../../core/types';

const recentEvents: Report[] = [];
const listeners = new Set<() => void>();

function ExampleFeatureScreen() {
  const [items, setItems] = useState<Report[]>(recentEvents);

  useEffect(() => {
    const sync = () => setItems([...recentEvents]);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="glass-surface rounded-[28px] p-6">
        <h1 className="text-primary-ink text-xl font-bold">
          Feature Registry Example
        </h1>
        <p className="text-secondary-ink mt-1 text-sm">
          This module registered route <code>/example</code> and listens to{' '}
          <code>report:created</code> via the typed Event Bus.
        </p>
      </div>

      <div className="glass-surface rounded-[28px] p-5">
        <p className="text-secondary-ink text-xs font-semibold uppercase tracking-wider">
          Captured Events ({items.length})
        </p>
        {items.length === 0 ? (
          <p className="text-secondary-ink mt-3 text-sm">
            No live <code>report:created</code> events observed in this session yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {items.map((rep) => (
              <li
                key={rep.id}
                className="glass-control rounded-2xl px-4 py-2.5 text-xs font-medium"
              >
                {rep.category} • {rep.lat.toFixed(4)}, {rep.lng.toFixed(4)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function registerExampleFeature(): void {
  registerFeature({
    id: 'example',
    routes: [{ path: '/example', element: <ExampleFeatureScreen /> }],
    onEvent: {
      'report:created': (report) => {
        recentEvents.unshift(report);
        if (recentEvents.length > 10) recentEvents.pop();
        listeners.forEach((fn) => fn());
      },
    },
  });
}

export { eventBus };
