import { useEffect, useState } from "react";
import { eventBus } from "../core/eventBus";

interface ToastState {
  message: string;
  kind: "info" | "success" | "warning" | "error";
}

export function Toast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = eventBus.on("toast:show", (payload) => {
      setToast({ message: payload.message, kind: payload.kind ?? "info" });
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
