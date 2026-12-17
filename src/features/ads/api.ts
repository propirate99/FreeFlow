import { distanceMeters } from "@core/geo";
import { supabase } from "@core/supabase";
import type { LatLng, ShopOffer } from "@core/types";

const DEMO_OFFERS: ShopOffer[] = [
  {
    id: "shop-1",
    name: "Malgudi Filter Coffee",
    lat: 12.3095,
    lng: 76.6455,
    offer: "15% off on filter coffee for FreeFlow clean-route commuters",
    radius_m: 1500,
    active: true,
  },
  {
    id: "shop-2",
    name: "Devaraja Fresh Mart",
    lat: 12.3106,
    lng: 76.6512,
    offer: "Free reusable tote on purchases above Rs. 299",
    radius_m: 1500,
    active: true,
  },
];

export async function fetchNearbyShopOffers(location: LatLng): Promise<ShopOffer[]> {
  if (supabase) {
    const { data, error } = await supabase.rpc("find_nearby_shop_offers", {
      p_lat: location.lat,
      p_lng: location.lng,
    });
    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map((row: Partial<ShopOffer>) => ({
        id: String(row.id),
        name: String(row.name),
        lat: location.lat,
        lng: location.lng,
        offer: String(row.offer),
        radius_m: Number(row.radius_m ?? 500),
        active: true,
        distance_m: Number(row.distance_m ?? 0),
      }));
    }
  }

  return DEMO_OFFERS.map((s) => ({
    ...s,
    distance_m: Math.round(distanceMeters(location, { lat: s.lat, lng: s.lng })),
  })).filter((s) => (s.distance_m ?? 0) <= s.radius_m);
}
