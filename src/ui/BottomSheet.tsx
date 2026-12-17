import type { ReactNode } from "react";

interface BottomSheetProps {
  title: string;
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
}

export function BottomSheet({ title, open, onClose, children }: BottomSheetProps) {
  if (!open) return null;

  return (
    <section className="ff-sheet" aria-label={title}>
      <header className="ff-sheet__header">
        <h3>{title}</h3>
        {onClose ? (
          <button type="button" className="ff-sheet__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        ) : null}
      </header>
      <div className="ff-sheet__body">{children}</div>
    </section>
  );
}
