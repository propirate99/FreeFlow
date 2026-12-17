import { useEffect, useRef, useState, type ReactNode } from "react";
import L, { type Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "../core/types";

interface MapViewProps {
  center?: LatLng;
  zoom?: number;
  children?: (map: LeafletMap) => ReactNode;
}

const DEFAULT_CENTER: LatLng = { lat: 12.3051, lng: 76.6551 }; // Mysuru

export function MapView({
  center = DEFAULT_CENTER,
  zoom = 13,
  children,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mapInstance, setMapInstance] = useState<LeafletMap | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom,
    });

    const tileUrl =
      import.meta.env.VITE_MAP_TILE_URL ??
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    L.tileLayer(tileUrl, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    setMapInstance(map);

    return () => {
      setMapInstance(null);
      map.remove();
    };
  }, [center.lat, center.lng, zoom]);

  return (
    <div className="ff-map-wrapper">
      <div ref={containerRef} className="ff-map" />
      {mapInstance && children ? children(mapInstance) : null}
    </div>
  );
}
