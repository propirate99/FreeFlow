import { useEffect } from "react";
import L from "leaflet";
import { CATEGORIES } from "@config/categories";
import type { MapLayerProps } from "@core/registry";

export function LiveReportsLayer({ map, reports }: MapLayerProps) {
  useEffect(() => {
    const layer = L.layerGroup().addTo(map);

    for (const report of reports) {
      if (report.status === "resolved" || report.status === "rejected") continue;
      const meta = CATEGORIES[report.category];
      const marker = L.circleMarker([report.lat, report.lng], {
        radius: 6 + report.severity * 1.5,
        color: meta?.color ?? "#ef4444",
        fillColor: meta?.color ?? "#ef4444",
        fillOpacity: 0.75,
        weight: 2,
      });

      marker.bindPopup(
        `<strong>${meta?.icon ?? "⚠️"} ${meta?.label ?? report.category}</strong><br/>` +
          `Dept: ${report.department}<br/>` +
          `Severity: ${report.severity}/5 · Priority: ${report.priority}`,
      );
      marker.addTo(layer);
    }

    return () => {
      map.removeLayer(layer);
    };
  }, [map, reports]);

  return null;
}
