import { useEffect } from 'react';
import L from 'leaflet';
import { Polyline, useMap } from 'react-leaflet';
import { ROUTE_COLORS } from '../../config/categories';
import type { LatLng, ScoredRoute } from '../../core/types';

interface RouteLayerProps {
  routes: ScoredRoute[];
  origin: LatLng;
  destination: LatLng | null;
}

export function RouteLayer({ routes, origin, destination }: RouteLayerProps) {
  const map = useMap();

  useEffect(() => {
    if (routes.length === 0 || !destination) return;
    const allPoints: L.LatLngTuple[] = [
      [origin.lat, origin.lng],
      [destination.lat, destination.lng],
    ];
    routes.forEach((route) => {
      route.geometry.forEach((pt) => {
        allPoints.push([pt.lat, pt.lng]);
      });
    });

    if (allPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(allPoints), {
        paddingTopLeft: [40, 110],
        paddingBottomRight: [40, 220],
        maxZoom: 16,
      });
    }
  }, [map, routes, origin.lat, origin.lng, destination]);

  if (routes.length === 0) return null;

  // Draw non-best routes underneath first, then best route on top
  const secondaryRoutes = routes.filter((r) => !r.isBest);
  const bestRoute = routes.find((r) => r.isBest);

  return (
    <>
      {secondaryRoutes.map((route) => {
        const hasBlockage = route.blockageCount > 0;
        return (
          <Polyline
            key={route.id}
            positions={route.geometry.map((pt) => [pt.lat, pt.lng])}
            pathOptions={{
              color: hasBlockage ? ROUTE_COLORS.blocked : ROUTE_COLORS.neutral,
              weight: hasBlockage ? 5 : 4,
              opacity: hasBlockage ? 0.85 : 0.55,
              dashArray: hasBlockage ? '10 10' : '4 8',
            }}
          />
        );
      })}

      {bestRoute ? (
        <Polyline
          key={bestRoute.id}
          positions={bestRoute.geometry.map((pt) => [pt.lat, pt.lng])}
          pathOptions={{
            color: ROUTE_COLORS.clear,
            weight: 7,
            opacity: 0.92,
          }}
        />
      ) : null}
    </>
  );
}
