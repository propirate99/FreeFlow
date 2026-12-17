import { useEffect, useState } from 'react';
import { findNearestDemoShop, subscribeShops } from '../../core/shopsStore';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type { LatLng, ShopOffer } from '../../core/types';

export function useNearestShopOffer(position: LatLng | null): ShopOffer | null {
  const [offer, setOffer] = useState<ShopOffer | null>(null);

  useEffect(() => {
    if (!position) return;

    if (!isSupabaseConfigured || !supabase) {
      setOffer(findNearestDemoShop(position));
      return subscribeShops(() => {
        setOffer(findNearestDemoShop(position));
      });
    }

    const client = supabase;
    let cancelled = false;
    const loadOffer = async () => {
      try {
        const { data, error } = await client.rpc('nearest_shop_offer', {
          p_lat: position.lat,
          p_lng: position.lng,
        });
        if (!cancelled && !error && Array.isArray(data) && data.length > 0) {
          const row = data[0] as ShopOffer;
          setOffer({
            ...row,
            offer: row.offer ?? row.offer_title ?? '',
            offer_title: row.offer_title ?? row.offer ?? '',
          });
          return;
        }
      } catch {
        // Fallback cleanly to demo shops if RPC isn't pushed yet
      }
      if (!cancelled) {
        setOffer(findNearestDemoShop(position));
      }
    };

    void loadOffer();
    return () => {
      cancelled = true;
    };
  }, [position?.lat, position?.lng]);

  return offer;
}
