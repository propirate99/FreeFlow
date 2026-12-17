import type { ComponentType } from 'react';
import type { Map as LeafletMap } from 'leaflet';
import { FEATURE_FLAGS, type FeatureFlagKey } from '../config/features';
import { eventBus, type AppEvents } from './eventBus';
import type {
  CivicReport,
  Feature,
  RegistryMapLayerProps,
  ScoredRoute,
  ScoredRouteCandidate,
} from './types';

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

const legacyRegistry = new Map<string, FeatureModule>();
const modularRegistry = new Map<string, Feature>();
const attachedUnsubscribers = new Map<string, (() => void)[]>();

function isModularFeature(value: FeatureModule | Feature): value is Feature {
  return 'routes' in value;
}

function isFeatureEnabled(feature: Feature): boolean {
  if (typeof feature.enabled === 'boolean') return feature.enabled;
  if (feature.id in FEATURE_FLAGS) {
    return Boolean(FEATURE_FLAGS[feature.id as FeatureFlagKey]);
  }
  return true;
}

export function registerFeature(feature: FeatureModule | Feature): void {
  if (!isModularFeature(feature)) {
    legacyRegistry.set(feature.id, feature);
    return;
  }

  if (!isFeatureEnabled(feature)) return;

  // Clean up prior subscriptions on HMR / StrictMode re-registration
  const previousUnsubs = attachedUnsubscribers.get(feature.id);
  if (previousUnsubs) {
    previousUnsubs.forEach((unsub) => unsub());
  }

  modularRegistry.set(feature.id, feature);

  if (feature.onEvent) {
    const unsubs: (() => void)[] = [];
    (Object.keys(feature.onEvent) as (keyof AppEvents)[]).forEach((eventName) => {
      const handler = feature.onEvent?.[eventName];
      if (!handler) return;
      const typedUnsub = eventBus.on(
        eventName,
        handler as (payload: AppEvents[typeof eventName]) => void,
      );
      unsubs.push(typedUnsub);
    });
    attachedUnsubscribers.set(feature.id, unsubs);
  }
}

export function getRegisteredFeatures(): FeatureModule[] {
  return Array.from(legacyRegistry.values()).sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100),
  );
}

export function getFeatures(): Feature[] {
  return Array.from(modularRegistry.values()).filter(isFeatureEnabled);
}

export function getRegisteredMapLayers(): ComponentType<RegistryMapLayerProps>[] {
  return getFeatures().flatMap((feature) => feature.mapLayers ?? []);
}

export function clearFeatureRegistry(): void {
  attachedUnsubscribers.forEach((unsubs) => unsubs.forEach((fn) => fn()));
  attachedUnsubscribers.clear();
  legacyRegistry.clear();
  modularRegistry.clear();
}
