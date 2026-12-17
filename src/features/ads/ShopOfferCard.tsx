import { useEffect, useState } from 'react';
import { haversine } from '@core/geo';
import type { LatLng, Shop, ShopOffer } from '@core/types';
import { fetchNearbyShopOffers } from './api';

export interface NearestShopMatch {
  shop: Shop;
  distanceM: number;
}

export const SEED_SHOPS: Shop[] = [
  {
    id: 'shop-1',
    name: 'Corner Bean Cafe',
    offer: '15% off iced coffee while traffic clears',
    lat: 12.972,
    lng: 77.5952,
    radius_m: 1500,
  },
  {
    id: 'shop-2',
    name: 'Metro Fresh Mart',
    offer: 'Free bottled water on orders above Rs. 150',
    lat: 12.975,
    lng: 77.599,
    radius_m: 1500,
  },
  {
    id: 'shop-3',
    name: 'QuickCharge EV & Snacks',
    offer: 'Rs. 50 off snack combo for FreeFlow commuters',
    lat: 12.9685,
    lng: 77.592,
    radius_m: 1500,
  },
];

/**
 * Pure helper: selects the nearest shop whose radius_m contains userLocation.
 */
export function nearestShopInRadius(
  userLocation: LatLng,
  shops: readonly Shop[],
): NearestShopMatch | null {
  let best: NearestShopMatch | null = null;

  for (const shop of shops) {
    const distanceM = haversine(userLocation, { lat: shop.lat, lng: shop.lng });
    if (distanceM <= shop.radius_m) {
      if (!best || distanceM < best.distanceM) {
        best = { shop, distanceM };
      }
    }
  }

  return best;
}

export interface ShopOfferCardProps {
  userLocation?: LatLng | null;
  location?: LatLng;
  shops?: readonly Shop[];
  onDismiss?: (shopId: string) => void;
}

export function ShopOfferCard({
  userLocation,
  location,
  shops,
  onDismiss,
}: ShopOfferCardProps) {
  const effectiveLocation = userLocation ?? location ?? null;
  const [fetchedOffers, setFetchedOffers] = useState<ShopOffer[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (shops || !effectiveLocation) return;
    let active = true;
    void fetchNearbyShopOffers(effectiveLocation).then((items) => {
      if (active) setFetchedOffers(items);
    });
    return () => {
      active = false;
    };
  }, [shops, effectiveLocation?.lat, effectiveLocation?.lng]);

  if (!effectiveLocation) return null;

  const candidateShops: readonly Shop[] = shops ?? (fetchedOffers.length > 0 ? fetchedOffers : SEED_SHOPS);
  const visibleShops = candidateShops.filter((s) => !dismissedIds.has(s.id));
  const match = nearestShopInRadius(effectiveLocation, visibleShops);

  if (!match) return null;

  const { shop, distanceM } = match;
  const formattedDistance = `${Math.round(distanceM)} m away`;

  const handleDismiss = () => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(shop.id);
      return next;
    });
    onDismiss?.(shop.id);
  };

  return (
    <aside
      aria-label="Nearby local offer"
      className="glass-surface-elevated pointer-events-auto max-w-xs rounded-[22px] p-3.5 shadow-xl"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
            Nearby Offer · {formattedDistance}
          </p>
          <h3 className="text-primary-ink truncate text-sm font-bold">{shop.name}</h3>
          <p className="text-secondary-ink mt-0.5 text-xs leading-snug">{shop.offer}</p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss shop offer"
          className="glass-control shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white/80"
        >
          Dismiss
        </button>
      </div>
    </aside>
  );
}

export default ShopOfferCard;
