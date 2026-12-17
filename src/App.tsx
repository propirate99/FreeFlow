import { useMemo, useState } from "react";
import { FEATURE_FLAGS } from "@config/features";
import { AuthProvider } from "@core/auth";
import { getRegisteredFeatures } from "@core/registry";
import { registerAdminFeature } from "@features/admin";
import { registerAdsFeature, ShopOfferCard } from "@features/ads";
import { AlertBanner, registerAlertsFeature, useNearbyAlerts } from "@features/alerts";
import { registerCleanlinessFeature } from "@features/cleanliness";
import { LiveReportsLayer, registerMapFeature, useRealtimeReports } from "@features/map";
import { registerReportFeature } from "@features/report";
import { DestinationSearch, registerRoutingFeature } from "@features/routing";
import { MapView } from "@ui/MapView";
import { Toast } from "@ui/Toast";

// Register modular features from the registry
if (FEATURE_FLAGS.enableRealtimeMap) registerMapFeature();
if (FEATURE_FLAGS.enableCameraOnlyReport) registerReportFeature();
if (FEATURE_FLAGS.enableRouting) registerRoutingFeature();
if (FEATURE_FLAGS.enableNearbyAlerts) registerAlertsFeature();
if (FEATURE_FLAGS.enableShopOffers) registerAdsFeature();
if (FEATURE_FLAGS.enableCleanRouteTag) registerCleanlinessFeature();
if (FEATURE_FLAGS.enableAdminDashboard) registerAdminFeature();

function FreeFlowShell() {
  const features = useMemo(() => getRegisteredFeatures(), []);
  const navFeatures = features.filter((f) => f.route);
  const [activeTab, setActiveTab] = useState<string>(navFeatures[0]?.id ?? "map");

  const { reports } = useRealtimeReports();
  const alerts = useNearbyAlerts(reports);

  const selectedFeature = navFeatures.find((f) => f.id === activeTab);
  const ActivePanel = selectedFeature?.Panel;

  return (
    <div className="ff-shell">
      <header className="ff-topbar">
        <div>
          <strong>FreeFlow</strong> <span className="ff-muted">Team OG · OP46</span>
        </div>
        <nav className="ff-nav" aria-label="Primary navigation">
          {navFeatures.map((feat) => (
            <button
              key={feat.id}
              type="button"
              className={feat.id === activeTab ? "is-active" : ""}
              onClick={() => setActiveTab(feat.id)}
            >
              {feat.icon} {feat.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="ff-main">
        {FEATURE_FLAGS.enableNearbyAlerts ? <AlertBanner alerts={alerts} /> : null}

        {activeTab === "map" ? (
          <>
            <MapView>
              {(map) => <LiveReportsLayer map={map} reports={reports} routes={[]} />}
            </MapView>
            {FEATURE_FLAGS.enableShopOffers ? <ShopOfferCard /> : null}
          </>
        ) : activeTab === "routing" ? (
          <DestinationSearch reports={reports} />
        ) : ActivePanel ? (
          <ActivePanel />
        ) : null}
      </main>

      <Toast />
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <FreeFlowShell />
    </AuthProvider>
  );
}

export default App;
