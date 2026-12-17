import type { ComponentType } from "react";
import type { Map as LeafletMap } from "leaflet";
import type { CivicReport, ScoredRoute, ScoredRouteCandidate } from "./types";

export interface MapLayerProps {
  map: LeafletMap;
  reports: CivicReport[];
  routes: (ScoredRoute | ScoredRouteCandidate)[];
}

export interface FeatureModule {
  id: string;
  label: string;
  icon: string;
  order?: number;
  route?: string;
  Panel?: ComponentType;
  MapLayer?: ComponentType<MapLayerProps>;
}

const registry = new Map<string, FeatureModule>();

export function registerFeature(feature: FeatureModule): void {
  registry.set(feature.id, feature);
}

export function getRegisteredFeatures(): FeatureModule[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100),
  );
}

export function clearFeatureRegistry(): void {
  registry.clear();
}
