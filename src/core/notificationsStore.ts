import { descriptionMentionsHuman } from './privacyFilter';

export type AppNotificationKind = 'alert' | 'offer' | 'system';

export interface AppNotification {
  id: string;
  kind: AppNotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  lat?: number;
  lng?: number;
  promoCode?: string;
}

const NOTIFS_KEY = 'freeflow_notifications_v1';
const MAX_NOTIFS = 30;
const listeners = new Set<() => void>();

function isBlockedHumanOrIndoorNotification(
  item: Pick<AppNotification, 'title' | 'body'>,
): boolean {
  return descriptionMentionsHuman(item.title) || descriptionMentionsHuman(item.body);
}

function loadStoredNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(NOTIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const filtered = (parsed as AppNotification[]).filter(
      (n) => !isBlockedHumanOrIndoorNotification(n),
    );
    if (filtered.length !== parsed.length) {
      localStorage.setItem(NOTIFS_KEY, JSON.stringify(filtered));
    }
    return filtered;
  } catch {
    return [];
  }
}

let items: AppNotification[] = loadStoredNotifications();

function persistAndNotify(): void {
  try {
    localStorage.setItem(NOTIFS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
  listeners.forEach((fn) => fn());
}

export function getNotifications(): AppNotification[] {
  return items;
}

export function addAppNotification(
  input: Omit<AppNotification, 'createdAt' | 'read'> & {
    createdAt?: string;
    read?: boolean;
  },
): void {
  if (isBlockedHumanOrIndoorNotification(input)) return;
  if (items.some((n) => n.id === input.id)) return;
  const nextItem: AppNotification = {
    ...input,
    createdAt: input.createdAt ?? new Date().toISOString(),
    read: input.read ?? false,
  };
  items = [nextItem, ...items].slice(0, MAX_NOTIFS);
  persistAndNotify();
}

export function markAllNotificationsRead(): void {
  if (items.every((n) => n.read)) return;
  items = items.map((n) => (n.read ? n : { ...n, read: true }));
  persistAndNotify();
}

export function markNotificationRead(id: string): void {
  if (!items.some((n) => n.id === id && !n.read)) return;
  items = items.map((n) => (n.id === id ? { ...n, read: true } : n));
  persistAndNotify();
}

export function subscribeNotifications(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
