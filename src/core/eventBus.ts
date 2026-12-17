import type {
  CivicReport,
  LatLng,
  Report,
  ScoredRoute,
  ScoredRouteCandidate,
} from './types';

export interface AppEvents {
  'report:created': Report;
  'report:resolved': Report;
  'route:started': {
    origin: LatLng;
    dest: LatLng;
    label?: string;
  };
  'report:submitted': CivicReport;
  'report:updated': CivicReport;
  'route:selected': ScoredRoute | ScoredRouteCandidate;
  'alert:nearby': { title: string; message: string; severity: number };
  'toast:show': { message: string; kind?: 'info' | 'success' | 'warning' | 'error' };
}

export type EventMap = AppEvents;

type EventKey = keyof AppEvents;
type Handler<K extends EventKey> = (payload: AppEvents[K]) => void;

const listeners: { [K in EventKey]: Set<Handler<K>> } = {
  'report:created': new Set(),
  'report:resolved': new Set(),
  'route:started': new Set(),
  'report:submitted': new Set(),
  'report:updated': new Set(),
  'route:selected': new Set(),
  'alert:nearby': new Set(),
  'toast:show': new Set(),
};

export const eventBus = {
  on<K extends EventKey>(event: K, handler: Handler<K>): () => void {
    listeners[event].add(handler);
    return () => {
      listeners[event].delete(handler);
    };
  },

  off<K extends EventKey>(event: K, handler: Handler<K>): void {
    listeners[event].delete(handler);
  },

  emit<K extends EventKey>(event: K, payload: AppEvents[K]): void {
    listeners[event].forEach((handler) => {
      handler(payload);
    });
  },
};
