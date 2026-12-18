/**
 * Swappable map, routing, and geocoding provider endpoints.
 * Defaults use OpenStreetMap / OSRM / Nominatim for low-volume educational prototype use.
 * Override VITE_MAP_TILE_URL, VITE_OSRM_URL, and VITE_NOMINATIM_URL in .env to switch
 * to commercial providers (e.g. MapTiler, hosted OSRM) with zero code changes.
 */
export const MAP_CONFIG = {
  tileUrl:
    (import.meta.env.VITE_MAP_TILE_URL as string | undefined)?.trim() ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileAttribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  osrmBaseUrl:
    (import.meta.env.VITE_OSRM_URL as string | undefined)?.trim() ||
    (import.meta.env.VITE_OSRM_BASE_URL as string | undefined)?.trim() ||
    'https://router.project-osrm.org',
  nominatimBaseUrl:
    (import.meta.env.VITE_NOMINATIM_URL as string | undefined)?.trim() ||
    (import.meta.env.VITE_NOMINATIM_BASE_URL as string | undefined)?.trim() ||
    'https://nominatim.openstreetmap.org',
} as const;
