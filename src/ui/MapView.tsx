import { useEffect, type ReactNode } from 'react';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { MAP_CONFIG } from '../config/maps';
import type { LatLng } from '../core/types';

export const DEMO_FALLBACK_CENTER: LatLng = {
  lat: 12.9716,
  lng: 77.5946,
};

interface MapCenterSyncProps {
  center: LatLng;
  zoom: number;
  shouldRecenter: boolean;
}

function MapCenterSync({ center, zoom, shouldRecenter }: MapCenterSyncProps) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (!shouldRecenter) return;
    map.flyTo([center.lat, center.lng], zoom, { duration: 0.65 });
  }, [map, center.lat, center.lng, zoom, shouldRecenter]);

  return null;
}

interface MapViewProps {
  center?: LatLng;
  zoom?: number;
  shouldRecenter?: boolean;
  className?: string;
  children?: ReactNode;
}

export function MapView({
  center = DEMO_FALLBACK_CENTER,
  zoom = 14,
  shouldRecenter = false,
  className = 'h-full w-full',
  children,
}: MapViewProps) {
  return (
    <div className={`relative z-0 isolate overflow-hidden ${className}`}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        zoomControl={false}
        scrollWheelZoom
        className="relative z-0 isolate h-full w-full"
      >
        <TileLayer
          attribution={MAP_CONFIG.tileAttribution}
          url={MAP_CONFIG.tileUrl}
        />
        <MapCenterSync
          center={center}
          zoom={zoom}
          shouldRecenter={shouldRecenter}
        />
        {children}
      </MapContainer>
    </div>
  );
}
