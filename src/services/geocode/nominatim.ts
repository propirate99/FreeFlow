import { MAP_CONFIG } from '../../config/maps';
import type { NominatimPlace } from '../../core/types';

interface RawNominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export interface GeocodeResult {
  displayName: string;
  location: { lat: number; lng: number };
}

const CACHE_PREFIX = 'ff_geocode_v1:';
const MIN_INTERVAL_MS = 1100;
const memoryCache = new Map<string, NominatimPlace[]>();
let lastRequestAt = 0;

function normalizeKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readCachedPlaces(key: string): NominatimPlace[] | null {
  const inMem = memoryCache.get(key);
  if (inMem) return inMem;

  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as NominatimPlace[];
        if (Array.isArray(parsed)) {
          memoryCache.set(key, parsed);
          return parsed;
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }
  return null;
}

function writeCachedPlaces(key: string, places: NominatimPlace[]): void {
  memoryCache.set(key, places);
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(places));
    } catch {
      // Ignore quota issues
    }
  }
}

export async function searchNominatimPlaces(
  query: string,
  options?: { enforceCooldownError?: boolean },
): Promise<NominatimPlace[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = normalizeKey(trimmed);
  const cached = readCachedPlaces(cacheKey);
  if (cached) return cached;

  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < MIN_INTERVAL_MS) {
    if (options?.enforceCooldownError) {
      throw new Error('Please wait 1 second between searches.');
    }
    await new Promise((resolve) => setTimeout(resolve, MIN_INTERVAL_MS - elapsed));
  }

  lastRequestAt = Date.now();
  const url = `${MAP_CONFIG.nominatimBaseUrl}/search?format=json&q=${encodeURIComponent(
    trimmed,
  )}&limit=5`;

  const response = await fetch(url, {
    headers: {
      'Accept-Language':
        (typeof navigator !== 'undefined' && navigator.language) || 'en',
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Search service error (${response.status})`);
  }

  const data = (await response.json()) as RawNominatimItem[];
  const parsed: NominatimPlace[] = data.map((item) => ({
    place_id: item.place_id,
    display_name: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
  }));

  writeCachedPlaces(cacheKey, parsed);
  return parsed;
}

export async function searchPlace(query: string): Promise<GeocodeResult[]> {
  try {
    const places = await searchNominatimPlaces(query);
    return places.map((place) => ({
      displayName: place.display_name,
      location: { lat: place.lat, lng: place.lng },
    }));
  } catch {
    return [];
  }
}
