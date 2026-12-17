import { registerFeature } from "@core/registry";
import { CleanRouteTag } from "./CleanRouteTag";

export function registerCleanlinessFeature() {
  registerFeature({
    id: "cleanliness",
    label: "Cleanliness",
    icon: "🌿",
    order: 60,
  });
}

export { CleanRouteTag };
