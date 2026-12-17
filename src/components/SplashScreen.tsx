import { useEffect, useState } from 'react';
import { FreeFlowMark } from './Icons';

export function SplashScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 450);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#EAF3FF]/90 backdrop-blur-xl transition-opacity duration-300"
    >
      <div className="glass-surface-elevated flex flex-col items-center rounded-[36px] px-10 py-8">
        <FreeFlowMark className="h-14 w-14 shadow-lg" />
        <p className="text-primary-ink mt-4 text-lg font-bold tracking-tight">
          CivicPulse • FreeFlow
        </p>
        <div className="mt-3 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-sky-600" />
        </div>
      </div>
    </div>
  );
}
