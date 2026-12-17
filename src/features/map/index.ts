import { registerFeature } from "@core/registry";
import { LiveReportsLayer } from "./LiveReportsLayer";

export function registerMapFeature() {
  registerFeature({
    id: "map",
    label: "Live Map",
    icon: "🗺️",
    order: 10,
    route: "/",
    MapLayer: LiveReportsLayer,
  });
}

export { LiveReportsLayer };
export { useRealtimeReports } from "./useRealtimeReports";
