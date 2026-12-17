import { OsrmRoutingProvider, type RoutingProvider } from "./osrm";

// Swap to Google/Mapbox RoutingProvider implementation here if migrating post-MVP.
export const routingProvider: RoutingProvider = new OsrmRoutingProvider();

export type { RoutingProvider };
export { OsrmRoutingProvider };
