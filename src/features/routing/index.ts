import { registerFeature } from "@core/registry";
import { DestinationSearch } from "./DestinationSearch";

export function registerRoutingFeature() {
  registerFeature({
    id: "routing",
    label: "Routes",
    icon: "🧭",
    order: 30,
    route: "/routes",
    Panel: DestinationSearch,
  });
}

export { DestinationSearch };
export { EmergencyToggle } from "./EmergencyToggle";
export { scoreRoutes } from "./routeScorer";
