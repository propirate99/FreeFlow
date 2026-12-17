import { useState } from "react";
import { eventBus } from "@core/eventBus";
import type { CivicReport, LatLng, ScoredRoute } from "@core/types";
import { searchPlace } from "@services/geocode/nominatim";
import { Button } from "@ui/Button";
import { EmergencyToggle } from "./EmergencyToggle";
import { routingProvider } from "./providers";
import { scoreRoutes } from "./routeScorer";

interface DestinationSearchProps {
  reports?: CivicReport[];
  onRoutesComputed?: (routes: ScoredRoute[]) => void;
}

const DEFAULT_ORIGIN: LatLng = { lat: 12.3051, lng: 76.6551 };
const DEFAULT_DEST: LatLng = { lat: 12.316, lng: 76.642 };

export function DestinationSearch({
  reports = [],
  onRoutesComputed,
}: DestinationSearchProps) {
  const [query, setQuery] = useState("K.R. Hospital, Mysuru");
  const [emergencyMode, setEmergencyMode] = useState(false);
  const [routes, setRoutes] = useState<ScoredRoute[]>([]);
  const [loading, setLoading] = useState(false);

  const handleFindRoutes = async () => {
    setLoading(true);
    try {
      const results = await searchPlace(query);
      const destination = results[0]?.location ?? DEFAULT_DEST;
      const candidates = await routingProvider.getAlternatives(
        DEFAULT_ORIGIN,
        destination,
      );
      const scored = scoreRoutes(candidates, reports, { emergencyMode });
      setRoutes(scored);
      onRoutesComputed?.(scored);
      const best = scored.find((r) => r.isRecommended);
      if (best) eventBus.emit("route:selected", best);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ff-card">
      <h2>Blockage-Aware Route Finder</h2>
      <div className="ff-row">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search destination..."
          className="ff-input"
        />
        <Button type="button" onClick={handleFindRoutes} disabled={loading}>
          {loading ? "Routing..." : "Find Safe Route"}
        </Button>
      </div>

      <EmergencyToggle enabled={emergencyMode} onChange={setEmergencyMode} />

      <ul className="ff-route-list">
        {routes.map((route) => (
          <li
            key={route.id}
            className={`ff-route-item ${route.isRecommended ? "is-best" : "is-penalized"}`}
          >
            <div>
              <strong>{route.summary ?? route.id}</strong>
              <span className="ff-badge">
                {route.isRecommended ? "Recommended" : "Higher Cost"}
              </span>
              {route.isCleanerRoute ? (
                <span className="ff-badge ff-badge--clean">Cleaner Route</span>
              ) : null}
            </div>
            <p className="ff-muted">
              ETA: {Math.round(route.totalCostSec / 60)} min · Blockages: {route.blockagesHit} ·
              Penalty: +{route.penaltySec}s
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
