import type { CivicReport, ScoredRoute, ScoredRouteCandidate } from "./types";

export interface EventMap {
  "report:submitted": CivicReport;
  "report:updated": CivicReport;
  "route:selected": ScoredRoute | ScoredRouteCandidate;
  "alert:nearby": { title: string; message: string; severity: number };
  "toast:show": { message: string; kind?: "info" | "success" | "warning" | "error" };
}

type Listener<T> = (payload: T) => void;

class EventBus {
  private listeners = new Map<keyof EventMap, Set<Listener<never>>>();

  on<K extends keyof EventMap>(event: K, listener: Listener<EventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => {
      set?.delete(listener as Listener<never>);
    };
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      (fn as Listener<EventMap[K]>)(payload);
    }
  }
}

export const eventBus = new EventBus();
