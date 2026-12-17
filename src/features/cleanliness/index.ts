import { registerFeature } from "@core/registry";

export function registerCleanlinessFeature() {
  registerFeature({
    id: "cleanliness",
    label: "Cleanliness",
    icon: "🌿",
    order: 60,
  });
}

export {
  CleanRouteBadge,
  CleanRouteTag,
  countWasteSpotsByRoute,
  getCleanestRouteIds,
} from "./CleanRouteTag";
