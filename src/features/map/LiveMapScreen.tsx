import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { useNavigate, useSearchParams } from 'react-router';
import { CameraIcon, LogoutIcon } from '../../components/Icons';
import { ROUTE_COLORS } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import { haversineDistanceMeters } from '../../core/geo';
import { getRegisteredMapLayers } from '../../core/registry';
import type {
  LatLng,
  NominatimPlace,
  Report,
  RouteOption,
  RoutingMode,
} from '../../core/types';
import { DEMO_FALLBACK_CENTER, MapView } from '../../ui/MapView';
import {
  AlertBanner,
  type NearbyAlert,
  requestNotificationBarPermission,
  useLocationSharing,
  useNearbyAlerts,
} from '../alerts';
import { ShopOfferBanner, useNearestShopOffer } from '../shops';
import { DestinationSearch } from '../routing/DestinationSearch';
import {
  buildCachedDemoRoutes,
  fetchOsrmRoutes,
} from '../routing/providers/osrm';
import { RouteLayer } from '../routing/RouteLayer';
import { scoreRoutes } from '../routing/routeScorer';
import { RouteSummary } from '../routing/RouteSummary';
import { LiveReportsLayer, ReportBottomSheet } from './LiveReportsLayer';
import { useRealtimeReports } from './useRealtimeReports';

const NEARBY_ALERT_METERS = 1000;

function createUserLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'ff-user-gps-dot',
    iconSize: L.point(20, 20),
    iconAnchor: L.point(10, 10),
    html: `<div style="
      width:18px;
      height:18px;
      border-radius:9999px;
      background:${ROUTE_COLORS.userLocation};
      border:3px solid ${ROUTE_COLORS.pinBorder};
      box-shadow:0 0 0 6px rgba(2, 132, 199, 0.25);
    "></div>`,
  });
}

export function LiveMapScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, signOut, pushToast } = useApp();

  const [userLocation, setUserLocation] = useState<LatLng>(DEMO_FALLBACK_CENTER);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [shouldRecenter, setShouldRecenter] = useState(false);

  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [destination, setDestination] = useState<NominatimPlace | null>(null);
  const [rawRoutes, setRawRoutes] = useState<RouteOption[]>([]);
  const [mode, setMode] = useState<RoutingMode>('normal');
  const [nearbyAlert, setNearbyAlert] = useState<NearbyAlert | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );

  const userLocationRef = useRef<LatLng>(userLocation);
  userLocationRef.current = userLocation;

  const lastGoodRoutesRef = useRef<RouteOption[]>([]);
  const sharedLoc = useLocationSharing(true);
  const nearestShop = useNearestShopOffer(userLocation);

  useEffect(() => {
    if (sharedLoc.position) {
      setUserLocation(sharedLoc.position);
      setGpsNotice(null);
    }
  }, [sharedLoc.position]);

  const { alerts: headingAlerts, dismissAlert: dismissHeadingAlert } = useNearbyAlerts(
    sharedLoc.position ?? userLocation,
    sharedLoc.heading,
  );

  // Initial browser geolocation with fallback to DEMO_FALLBACK_CENTER
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsNotice('GPS unavailable — showing demo area');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPos: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(nextPos);
        setShouldRecenter(true);
        setGpsNotice(null);
      },
      () => {
        setUserLocation(DEMO_FALLBACK_CENTER);
        setGpsNotice('Location access denied — centered on demo zone');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }, []);

  const handleNewRealtimeReport = useCallback((report: Report) => {
    const dist = haversineDistanceMeters(userLocationRef.current, {
      lat: report.lat,
      lng: report.lng,
    });
    if (dist <= NEARBY_ALERT_METERS) {
      setNearbyAlert({ report, distanceMeters: dist });
    }
  }, []);

  const { reports, error: reportsError } = useRealtimeReports({
    onReportInserted: handleNewRealtimeReport,
  });

  // If URL includes ?report=<id>, select it once reports load
  useEffect(() => {
    const paramId = searchParams.get('report');
    if (!paramId) return;
    const match = reports.find((r) => r.id === paramId);
    if (match) {
      setSelectedReport(match);
    }
  }, [reports, searchParams]);

  // If the currently inspected report gets resolved in real time, close its sheet
  useEffect(() => {
    if (selectedReport && !reports.some((r) => r.id === selectedReport.id)) {
      setSelectedReport(null);
    }
  }, [reports, selectedReport]);

  const loadRoutesForDestination = useCallback(
    async (place: NominatimPlace) => {
      setShouldRecenter(false);
      try {
        const fetched = await fetchOsrmRoutes(userLocation, {
          lat: place.lat,
          lng: place.lng,
        });
        setRawRoutes(fetched);
        lastGoodRoutesRef.current = fetched;
      } catch {
        if (lastGoodRoutesRef.current.length > 0) {
          setRawRoutes(lastGoodRoutesRef.current);
          pushToast('OSRM routing unavailable — kept last route', 'error');
        } else {
          const fallback = buildCachedDemoRoutes(userLocation, {
            lat: place.lat,
            lng: place.lng,
          });
          setRawRoutes(fallback);
          pushToast('OSRM unreachable — loaded cached demo route', 'error');
        }
      }
    },
    [userLocation, pushToast],
  );

  const scoredRoutes = useMemo(() => {
    if (rawRoutes.length === 0) return [];
    return scoreRoutes(rawRoutes, reports, mode);
  }, [rawRoutes, reports, mode]);

  const blockingReportIds = useMemo(() => {
    const ids = new Set<string>();
    scoredRoutes.forEach((route) => {
      if (route.blockageCount > 0) {
        route.blockingReportIds.forEach((id) => ids.add(id));
      }
    });
    return ids;
  }, [scoredRoutes]);

  const userIcon = useMemo(() => createUserLocationIcon(), []);

  const handleSelectDestination = (place: NominatimPlace) => {
    setDestination(place);
    setSelectedReport(null);
    void loadRoutesForDestination(place);
  };

  const handleClearRoute = () => {
    setDestination(null);
    setRawRoutes([]);
  };

  const handleReroute = () => {
    setNearbyAlert(null);
    if (destination) {
      void loadRoutesForDestination(destination);
    }
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      {/* Full-Screen Live Map */}
      <MapView
        center={userLocation}
        zoom={14}
        shouldRecenter={shouldRecenter}
        className="h-full w-full"
      >
        <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon} />

        {destination ? (
          <Marker position={[destination.lat, destination.lng]} />
        ) : null}

        <RouteLayer
          routes={scoredRoutes}
          origin={userLocation}
          destination={destination ? { lat: destination.lat, lng: destination.lng } : null}
        />

        <LiveReportsLayer
          reports={reports}
          blockingReportIds={blockingReportIds}
          selectedReport={selectedReport}
          onSelectReport={(report) => setSelectedReport(report)}
          onCloseSheet={() => setSelectedReport(null)}
        />

        {getRegisteredMapLayers().map((Layer, idx) => (
          <Layer key={idx} reports={reports} userLocation={userLocation} />
        ))}
      </MapView>

      {/* Top Overlay: Navigation Pill + Destination Search + 1km Alert Toast */}
      <header
        className="pointer-events-none absolute inset-x-0 top-0 z-30 mx-auto max-w-xl px-3 pt-3"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div className="pointer-events-auto mb-2 flex items-center justify-between gap-2">
          <div className="glass-surface-elevated flex items-center gap-1 rounded-full p-1">
            <button
              type="button"
              onClick={() => navigate(user.role === 'admin' ? '/admin' : '/user')}
              className="rounded-full px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-white/60"
            >
              {user.role === 'admin' ? 'Admin' : 'Home'}
            </button>
            {user.role === 'admin' ? (
              <button
                type="button"
                onClick={() => navigate('/admin?section=dispatch')}
                className="rounded-full px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-white/60"
              >
                Dispatch
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                void signOut().then(() => navigate('/', { replace: true }));
              }}
              aria-label="Logout"
              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-500/15"
            >
              <LogoutIcon className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void requestNotificationBarPermission().then((perm) => {
                  setNotifPerm(perm);
                  pushToast(
                    perm === 'granted'
                      ? 'OS notification bar alerts enabled'
                      : 'Notification permission not granted',
                    perm === 'granted' ? 'success' : 'info',
                  );
                });
              }}
              className={`glass-surface-elevated rounded-full px-3 py-2 text-[11px] font-semibold transition ${
                notifPerm === 'granted' ? 'text-emerald-800' : 'text-slate-800'
              }`}
            >
              {notifPerm === 'granted' ? '🔔 Alerts ON' : '🔔 Enable Alerts'}
            </button>

            <button
              type="button"
              onClick={() => navigate('/report')}
              className="spring-press flex items-center gap-1.5 rounded-full bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-sky-600/30"
            >
              <CameraIcon className="h-3.5 w-3.5" />
              <span>Report</span>
            </button>
          </div>
        </div>

        <div className="pointer-events-auto">
          <DestinationSearch
            selectedDestination={destination}
            onSelectDestination={handleSelectDestination}
            onClearDestination={handleClearRoute}
          />
        </div>

        {gpsNotice || reportsError ? (
          <div className="glass-surface-elevated pointer-events-auto mt-2 rounded-2xl px-3.5 py-2 text-xs font-medium text-slate-800">
            {reportsError ?? gpsNotice}
          </div>
        ) : null}

        <div className="pointer-events-auto">
          <AlertBanner
            alerts={headingAlerts}
            alert={
              nearbyAlert && headingAlerts.some((a) => a.id === nearbyAlert.report.id)
                ? null
                : nearbyAlert
            }
            userPosition={userLocation}
            hasActiveRoute={Boolean(destination)}
            onReroute={handleReroute}
            onDismiss={(id) => {
              if (id) dismissHeadingAlert(id);
              if (!id || nearbyAlert?.report.id === id) {
                setNearbyAlert(null);
              }
            }}
          />
          <ShopOfferBanner offer={nearestShop} />
        </div>
      </header>

      {/* Bottom Sheet: Pin Details takes priority over Route Summary on small screens */}
      {selectedReport ? (
        <ReportBottomSheet
          report={selectedReport}
          onClose={() => setSelectedReport(null)}
        />
      ) : destination && scoredRoutes.length > 0 ? (
        <RouteSummary
          routes={scoredRoutes}
          reports={reports}
          mode={mode}
          destinationName={destination.display_name.split(',')[0] ?? 'Destination'}
          onToggleMode={(nextMode) => setMode(nextMode)}
          onClearRoute={handleClearRoute}
        />
      ) : null}
    </div>
  );
}
