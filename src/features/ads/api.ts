import { distanceMeters } from '@core/geo';
import { DEMO_SHOPS } from '@core/shopsStore';
import { supabase } from '@core/supabase';
import type { LatLng, ShopOffer } from '@core/types';

export async function fetchNearbyShopOffers(location: LatLng): Promise<ShopOffer[]> {
  if (supabase) {
    const { data, error } = await supabase.rpc('find_nearby_shop_offers', {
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

  return DEMO_SHOPS.map((s) => ({
    ...s,
    distance_m: Math.round(distanceMeters(location, { lat: s.lat, lng: s.lng })),
  })).filter((s) => (s.distance_m ?? 0) <= s.radius_m);
}
