import type { CategoryId, CategoryItem, Department } from '../core/types';

export const DEPARTMENTS: readonly Department[] = [
  'Sanitation',
  'Parks',
  'Traffic Police',
  'Public Works',
  'Police',
  'Civic Maintenance',
] as const;

export const ROUTE_COLORS = {
  clear: '#16A34A',
  blocked: '#EF4444',
  neutral: '#64748B',
  blockingPulse: '#EF4444',
  userLocation: '#0284C7',
  pinBorder: '#FFFFFF',
} as const;

export const CATEGORIES: readonly CategoryItem[] = [
  {
    id: 'tree',
    label: 'Fallen Tree',
    emoji: '🌳',
    color: '#16A34A',
    type: 'blockage',
    department: 'Parks',
    weight: 4,
  },
  {
    id: 'accident',
    label: 'Accident',
    emoji: '🚨',
    color: '#EF4444',
    type: 'blockage',
    department: 'Traffic Police',
    weight: 5,
  },
  {
    id: 'construction',
    label: 'Construction',
    emoji: '🚧',
    color: '#F59E0B',
    type: 'blockage',
    department: 'Public Works',
    weight: 3,
  },
  {
    id: 'event',
    label: 'Crowd / Event',
    emoji: '🎪',
    color: '#8B5CF6',
    type: 'blockage',
    department: 'Police',
    weight: 2,
  },
  {
    id: 'drainage',
    label: 'Drainage / Flood',
    emoji: '🌊',
    color: '#0EA5E9',
    type: 'cleanliness',
    department: 'Civic Maintenance',
    weight: 4,
  },
  {
    id: 'waste',
    label: 'Illegal Waste',
    emoji: '🗑️',
    color: '#10B981',
    type: 'cleanliness',
    department: 'Sanitation',
    weight: 2,
  },
  {
    id: 'damage',
    label: 'Road Damage',
    emoji: '🕳️',
    color: '#F97316',
    type: 'blockage',
    department: 'Public Works',
    weight: 3,
  },
] as const;

export const CATEGORY_BY_ID: Record<CategoryId, CategoryItem> = {
  tree: CATEGORIES[0],
  accident: CATEGORIES[1],
  construction: CATEGORIES[2],
  event: CATEGORIES[3],
  drainage: CATEGORIES[4],
  waste: CATEGORIES[5],
  damage: CATEGORIES[6],
};

const ALIAS_MAP: Record<string, CategoryId> = {
  fallen_tree: 'tree',
  festival: 'event',
  property_damage: 'damage',
};

export function getCategoryMeta(id: string): CategoryItem {
  if (id in CATEGORY_BY_ID) {
    return CATEGORY_BY_ID[id as CategoryId];
  }
  const alias = ALIAS_MAP[id];
  if (alias) {
    return CATEGORY_BY_ID[alias];
  }
  return CATEGORIES[6];
}
