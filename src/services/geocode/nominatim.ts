import type { LatLng } from "../../core/types";

export interface GeocodeResult {
  displayName: string;
  location: LatLng;
}

let lastRequestAt = 0;

async function throttleNominatim(): Promise<void> {
  const wait = Math.max(0, 1100 - (Date.now() - lastRequestAt));
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  lastRequestAt = Date.now();
}

export async function searchPlace(query: string): Promise<GeocodeResult[]> {
  if (!query.trim()) return [];
  const baseUrl =
    import.meta.env.VITE_NOMINATIM_BASE_URL ?? "https://nominatim.openstreetmap.org";

  try {
    await throttleNominatim();
    const url = new URL("/search", baseUrl);
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "5");

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];

    const items = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
    }>;

    return items.map((item) => ({
      displayName: item.display_name,
      location: { lat: Number(item.lat), lng: Number(item.lon) },
    }));
  } catch {
    return [];
  }
}
