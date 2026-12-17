import { useEffect, useState } from "react";
import type { LatLng, ShopOffer } from "@core/types";
import { fetchNearbyShopOffers } from "./api";

export function ShopOfferCard({
  location = { lat: 12.309, lng: 76.648 },
}: {
  location?: LatLng;
}) {
  const [offers, setOffers] = useState<ShopOffer[]>([]);

  useEffect(() => {
    fetchNearbyShopOffers(location).then(setOffers);
  }, [location.lat, location.lng]);

  if (offers.length === 0) return null;

  return (
    <aside className="ff-offer-card" aria-label="Local shop offer">
      <span className="ff-offer-tag">Local Shop Offer</span>
      <strong>{offers[0].name}</strong>
      <p>{offers[0].offer}</p>
      {offers[0].distance_m != null ? (
        <small>{offers[0].distance_m} m away</small>
      ) : null}
    </aside>
  );
}
