import { registerFeature } from "@core/registry";
import { ShopOfferCard } from "./ShopOfferCard";

export function registerAdsFeature() {
  registerFeature({
    id: "ads",
    label: "Offers",
    icon: "🏪",
    order: 50,
  });
}

export { ShopOfferCard };
