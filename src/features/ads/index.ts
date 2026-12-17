import { registerFeature } from "@core/registry";

export function registerAdsFeature() {
  registerFeature({
    id: "ads",
    label: "Offers",
    icon: "🏪",
    order: 50,
  });
}

export {
  nearestShopInRadius,
  SEED_SHOPS,
  ShopOfferCard,
} from "./ShopOfferCard";
