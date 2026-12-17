import { useEffect, useState } from "react";
import { PRIORITY_CONFIG } from "@config/priority";
import { eventBus } from "@core/eventBus";
import { distanceMeters } from "@core/geo";
import type { CivicReport, LatLng } from "@core/types";

export interface NearbyAlert {
  id: string;
  title: string;
  message: string;
  severity: number;
}

export function useNearbyAlerts(
  reports: CivicReport[],
  userLocation: LatLng = { lat: 12.312, lng: 76.649 },
) {
  const [alerts, setAlerts] = useState<NearbyAlert[]>([]);

  useEffect(() => {
    const activeNearby = reports
      .filter(
        (r) =>
          r.is_real &&
          r.status !== "resolved" &&
          r.status !== "rejected" &&
          distanceMeters(userLocation, { lat: r.lat, lng: r.lng }) <=
            PRIORITY_CONFIG.alertRadiusMeters,
      )
      .slice(0, 3)
      .map((r) => ({
        id: r.id,
        title: `${r.category.replace("_", " ")} ahead`,
        message: `${r.ai_description} · Assigned: ${r.department}`,
        severity: r.severity,
      }));

    setAlerts(activeNearby);
  }, [reports, userLocation.lat, userLocation.lng]);

  useEffect(() => {
    const unsub = eventBus.on("report:submitted", (r) => {
      if (
        r.is_real &&
        distanceMeters(userLocation, { lat: r.lat, lng: r.lng }) <=
          PRIORITY_CONFIG.alertRadiusMeters
      ) {
        eventBus.emit("alert:nearby", {
          title: `New ${r.category} within 1 km`,
          message: "Alternate route suggested.",
          severity: r.severity,
        });
      }
    });
    return unsub;
  }, [userLocation.lat, userLocation.lng]);

  return alerts;
}
