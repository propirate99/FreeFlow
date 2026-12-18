import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { useNavigate, useSearchParams } from 'react-router';
import { CameraIcon, LogoutIcon } from '../../components/Icons';
import { InstallAppBanner } from '../../components/InstallAppBanner';
import { NotificationCenterSheet } from '../../components/NotificationCenterSheet';
import { getCategoryMeta, ROUTE_COLORS } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import { eventBus } from '../../core/eventBus';
import { formatCountdownMmSs, formatDurationCompact } from '../../core/formatDuration';
import { haversineDistanceMeters } from '../../core/geo';
import {
  addAppNotification,
  getNotifications,
  subscribeNotifications,
} from '../../core/notificationsStore';
import { getRegisteredMapLayers } from '../../core/registry';
import { isReportVerifiedActive } from '../../core/reportStatus';
import { getCitizenWallet, subscribeCitizenWallet } from '../../core/rewardsStore';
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
  ensureWebPushSubscribed,
  type NearbyAlert,
  pushSystemNotificationBar,
  saveWatchedRoute,
  useLocationSharing,
  useNearbyAlerts,
} from '../alerts';
import { DestinationSearch } from '../routing/DestinationSearch';
import {
  buildCachedDemoRoutes,
  fetchOsrmRoutes,
} from '../routing/providers/osrm';
import { RouteLayer } from '../routing/RouteLayer';
import { scoreRoutes } from '../routing/routeScorer';
import { RouteSummary } from '../routing/RouteSummary';
import type { ScoredRoute } from '../../core/types';
import { ShopOfferBanner } from '../shops/ShopOfferBanner';
import { useNearestShopOffer } from '../shops/useNearestShopOffer';
import { LiveReportsLayer, ReportBottomSheet } from './LiveReportsLayer';
import { StillThereCard } from './StillThereCard';
import { useRealtimeReports } from './useRealtimeReports';

type MapPinFilter = 'all' | 'blockage' | 'cleanliness';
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
      box-shadow:0 0 0 6px rgba(2, 132, 199, 0.28);
    "></div>`,
  });
}

export function LiveMapScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    user,
    isAdminActive,
    adminSecondsRemaining,
    sessionElapsedSeconds,
    signOut,
    pushToast,
    setCommandOpen,
  } = useApp();

  const sharedGeo = useLocationSharing(true);
  const [userLocation, setUserLocation] = useState<LatLng>(DEMO_FALLBACK_CENTER);
  const [shouldRecenter, setShouldRecenter] = useState(false);
  const [hasCenteredOnce, setHasCenteredOnce] = useState(false);

  const [pinFilter, setPinFilter] = useState<MapPinFilter>('all');
  const [showOffers, setShowOffers] = useState(true);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [destination, setDestination] = useState<NominatimPlace | null>(null);
  const [rawRoutes, setRawRoutes] = useState<RouteOption[]>([]);
  const [mode, setMode] = useState<RoutingMode>('normal');
  const [watchingRoute, setWatchingRoute] = useState(false);
  const [votedOrDismissedIds, setVotedOrDismissedIds] = useState<string[]>([]);
  const [nearbyAlert, setNearbyAlert] = useState<NearbyAlert | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(
    () => getNotifications().filter((n) => !n.read).length,
  );
  const [points, setPoints] = useState<number>(() => getCitizenWallet().points);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );

  const userLocationRef = useRef<LatLng>(userLocation);
  userLocationRef.current = userLocation;
  const lastGoodRoutesRef = useRef<RouteOption[]>([]);

  useEffect(() => {
    if (sharedGeo.position) {
      setUserLocation(sharedGeo.position);
      if (!hasCenteredOnce) {
        setHasCenteredOnce(true);
        setShouldRecenter(true);
      }
    }
  }, [sharedGeo.position, hasCenteredOnce]);

  useEffect(() => {
    const unsubNotif = subscribeNotifications(() => {
      setUnreadCount(getNotifications().filter((n) => !n.read).length);
    });
    const unsubWallet = subscribeCitizenWallet(() => {
      setPoints(getCitizenWallet().points);
    });
    return () => {
      unsubNotif();
      unsubWallet();
    };
  }, []);

  const handleNewRealtimeReport = useCallback((report: Report) => {
    if (!isReportVerifiedActive(report)) return;
    if (
      typeof report.confidence === 'number' &&
      report.confidence < 0.7 &&
      !report.verified &&
      report.cluster_count < 2
    ) {
      return;
    }
    const dist = haversineDistanceMeters(userLocationRef.current, {
      lat: report.lat,
      lng: report.lng,
    });
    const acceptableRadius = report.alert_radius_m ?? NEARBY_ALERT_METERS;
    if (dist <= acceptableRadius) {
      setNearbyAlert({ report, distanceMeters: dist });
    }
  }, []);

  const { reports, error: reportsError } = useRealtimeReports({
    onReportInserted: handleNewRealtimeReport,
  });

  const { alerts: headingAlerts, dismissAlert: dismissHeadingAlert } = useNearbyAlerts(
    sharedGeo.position ?? userLocation,
    sharedGeo.heading,
    sharedGeo.speed ?? 0,
  );

  const nearestOffer = useNearestShopOffer(userLocation);

  // Sync incoming nearby alerts to Notification Center + OS Notification Bar
  useEffect(() => {
    headingAlerts.forEach((alert) => {
      const meta = getCategoryMeta(alert.category);
      const rounded = Math.max(10, Math.round(alert.distance / 10) * 10);
      addAppNotification({
        id: `alert-${alert.id}`,
        kind: 'alert',
        title: `${meta.emoji} ${meta.label} (${rounded} m away)`,
        body: alert.ai_description ?? 'Live road hazard detected near your route.',
        lat: alert.lat,
        lng: alert.lng,
      });
      void pushSystemNotificationBar({
        title: `${meta.emoji} ${meta.label} ahead`,
        body: `~${rounded} m from you — tap for bypass route.`,
        tag: `report-${alert.id}`,
        origin: userLocationRef.current,
        reportLocation: { lat: alert.lat, lng: alert.lng },
        urgent: alert.severity >= 4,
      });
    });
  }, [headingAlerts]);

  // Sync nearest local shop offer into Notification Center
  useEffect(() => {
    if (!nearestOffer) return;
    const headline = nearestOffer.offer_title ?? nearestOffer.offer;
    const promo = nearestOffer.promo_code ?? 'FLOW15';
    addAppNotification({
      id: `offer-${nearestOffer.id}`,
      kind: 'offer',
      title: `🏷️ ${nearestOffer.name} • Nearby Offer`,
      body: `${headline} (Code: ${promo})`,
      promoCode: promo,
    });
  }, [nearestOffer]);

  useEffect(() => {
    const paramId = searchParams.get('report');
    if (paramId) {
      const match = reports.find((r) => r.id === paramId);
      if (match) {
        setSelectedReport(match);
        return;
      }
    }

    const alertLat = Number(searchParams.get('alertLat'));
    const alertLng = Number(searchParams.get('alertLng'));
    if (Number.isFinite(alertLat) && Number.isFinite(alertLng) && alertLat !== 0 && alertLng !== 0) {
      let nearest: Report | null = null;
      let minDist = Infinity;
      for (const r of reports) {
        const d = haversineDistanceMeters({ lat: alertLat, lng: alertLng }, { lat: r.lat, lng: r.lng });
        if (d < minDist && d <= 200) {
          minDist = d;
          nearest = r;
        }
      }
      if (nearest) {
        setSelectedReport(nearest);
      }
    }
  }, [reports, searchParams]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; data?: { appUrl?: string } } | null;
      if (payload?.type !== 'FREEFLOW_NOTIFICATION_CLICK') return;
      const appUrl = payload.data?.appUrl;
      if (!appUrl || !appUrl.includes('alertLat=')) return;
      try {
        const parsed = new URL(appUrl, window.location.origin);
        const lat = Number(parsed.searchParams.get('alertLat'));
        const lng = Number(parsed.searchParams.get('alertLng'));
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const nearest = reports.find(
            (r) => haversineDistanceMeters({ lat, lng }, { lat: r.lat, lng: r.lng }) <= 200,
          );
          if (nearest) setSelectedReport(nearest);
        }
      } catch {
        // Ignore malformed deep link
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [reports]);

  useEffect(() => {
    if (selectedReport && !reports.some((r) => r.id === selectedReport.id)) {
      setSelectedReport(null);
    }
  }, [reports, selectedReport]);

  const loadRoutesForCoords = useCallback(
    async (destCoords: LatLng) => {
      setShouldRecenter(false);
      try {
        const fetched = await fetchOsrmRoutes(userLocation, destCoords);
        setRawRoutes(fetched);
        lastGoodRoutesRef.current = fetched;
      } catch {
        if (lastGoodRoutesRef.current.length > 0) {
          setRawRoutes(lastGoodRoutesRef.current);
          pushToast('Routing server busy — kept your previous route', 'error');
        } else {
          const fallback = buildCachedDemoRoutes(userLocation, destCoords);
          setRawRoutes(fallback);
          pushToast('Offline routing fallback active', 'error');
        }
      }
    },
    [userLocation, pushToast],
  );

  // Listen for reroute triggers from event bus
  useEffect(() => {
    return eventBus.on('route:started', (payload) => {
      setDestination({
        place_id: Date.now(),
        display_name: payload.label ?? 'Safe Bypass Route',
        lat: payload.dest.lat,
        lng: payload.dest.lng,
      });
      void loadRoutesForCoords(payload.dest);
    });
  }, [loadRoutesForCoords]);

  const visibleReports = useMemo(() => {
    if (pinFilter === 'all') return reports;
    return reports.filter((r) => r.type === pinFilter);
  }, [reports, pinFilter]);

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
    void loadRoutesForCoords({ lat: place.lat, lng: place.lng });
  };

  const handleClearRoute = () => {
    setDestination(null);
    setRawRoutes([]);
    setWatchingRoute(false);
  };

  const handleWatchRoute = async (route: ScoredRoute) => {
    setWatchingRoute(true);
    try {
      await saveWatchedRoute(route.geometry, 2);
      void ensureWebPushSubscribed(sharedGeo.position ?? userLocationRef.current);
    } catch {
      // Ignore watch persistence errors in demo fallback
    }
    pushToast('Watching active corridor for 2 hours', 'success');
  };

  const nearbyPromptCandidate = useMemo(() => {
    const activePos = sharedGeo.position ?? userLocation;
    let closest: { report: Report; distance: number } | null = null;
    for (const r of reports) {
      if (r.type !== 'blockage' || votedOrDismissedIds.includes(r.id)) continue;
      const dist = haversineDistanceMeters(activePos, { lat: r.lat, lng: r.lng });
      if (dist <= 200 && (!closest || dist < closest.distance)) {
        closest = { report: r, distance: dist };
      }
    }
    return closest;
  }, [reports, sharedGeo.position, userLocation, votedOrDismissedIds]);

  const handleReroute = () => {
    setNearbyAlert(null);
    if (destination) {
      void loadRoutesForCoords({ lat: destination.lat, lng: destination.lng });
    }
  };

  const handleRecenter = () => {
    const target = sharedGeo.position ?? DEMO_FALLBACK_CENTER;
    setUserLocation(target);
    setShouldRecenter(false);
    window.setTimeout(() => setShouldRecenter(true), 20);
  };

  const handleEnableNotifications = () => {
    void ensureWebPushSubscribed(sharedGeo.position ?? userLocationRef.current).then(
      (res) => {
        const perm =
          typeof Notification !== 'undefined' ? Notification.permission : 'denied';
        setNotifPerm(perm);
        pushToast(
          res.ok
            ? 'OS notification bar push alerts enabled'
            : res.reason ?? 'Notification permission not granted',
          res.ok ? 'success' : 'info',
        );
      },
    );
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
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
          destination={
            destination ? { lat: destination.lat, lng: destination.lng } : null
          }
        />

        <LiveReportsLayer
          reports={visibleReports}
          blockingReportIds={blockingReportIds}
          selectedReport={selectedReport}
          onSelectReport={(report) => setSelectedReport(report)}
          onCloseSheet={() => setSelectedReport(null)}
        />

        {getRegisteredMapLayers().map((Layer, idx) => (
          <Layer key={idx} reports={visibleReports} userLocation={userLocation} />
        ))}
      </MapView>

      {/* Top Mobile & Desktop Liquid Glass Overlay */}
      <header
        className="pointer-events-none absolute inset-x-0 top-0 z-30 mx-auto max-w-2xl px-3 pt-2.5 lg:max-w-5xl"
        style={{ paddingTop: 'max(0.65rem, env(safe-area-inset-top))' }}
      >
        {/* Mobile Status Row: FreeFlow Live + Points + Admin + Sign In + Bell */}
        <div className="pointer-events-auto mb-2 flex items-center justify-between gap-1.5 lg:hidden">
          <div className="glass-surface-elevated flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-primary-ink text-xs font-bold whitespace-nowrap">
              FreeFlow
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-1">
            {user ? (
              <button
                type="button"
                onClick={() => navigate('/home')}
                aria-label="Citizen feed and reward points"
                className="glass-surface-elevated spring-press text-primary-ink flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-bold whitespace-nowrap"
              >
                <span>🪙</span>
                <span>{user.reward_points || points}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/home')}
                aria-label="Sign in to view rewards and feed"
                className="glass-surface-elevated spring-press text-primary-ink flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap"
              >
                <span aria-hidden="true">🔒</span>
                <span className="hidden min-[375px]:inline">Feed</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="glass-surface-elevated spring-press text-primary-ink flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap"
            >
              <span>Admin</span>
              {isAdminActive ? (
                <span className="text-[10px] font-bold text-amber-600 tabular-nums">
                  {formatCountdownMmSs(adminSecondsRemaining)}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => navigate(user ? '/settings' : '/login')}
              aria-label={user ? 'Account settings' : 'Sign in'}
              className="glass-surface-elevated spring-press flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-sky-600 whitespace-nowrap"
            >
              {user ? (
                <>
                  <span>{user.avatar_initials}</span>
                  <span className="text-secondary-ink text-[10px] whitespace-nowrap tabular-nums">
                    ⏱{formatDurationCompact(sessionElapsedSeconds)}
                  </span>
                </>
              ) : (
                'Sign In'
              )}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="glass-surface-elevated spring-press text-primary-ink relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm"
            >
              <span>🔔</span>
              {unreadCount > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        {/* Desktop Compact Nav Bar */}
        <div className="pointer-events-auto mb-2 hidden items-center justify-between gap-2 lg:flex">
          <div className="glass-surface-elevated flex shrink-0 items-center gap-0.5 rounded-full p-1">
            <span className="text-primary-ink flex shrink-0 items-center gap-1.5 px-2.5 text-xs font-bold whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              FreeFlow
            </span>
            <button
              type="button"
              onClick={() => navigate('/home')}
              className="text-primary-ink shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
            >
              {!user ? '🔒 ' : ''}Feed{user ? ` (${user.reward_points || points})` : ''}
            </button>
            <button
              type="button"
              onClick={() => navigate('/offers')}
              className="text-primary-ink shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
            >
              {!user ? '🔒 ' : ''}Offers
            </button>
            <button
              type="button"
              onClick={() => navigate('/activity')}
              className="text-primary-ink shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
            >
              {!user ? '🔒 ' : ''}Activity
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-primary-ink shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
            >
              Admin{isAdminActive ? ` (${formatCountdownMmSs(adminSecondsRemaining)})` : ''}
            </button>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="text-primary-ink shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
            >
              {!user ? '🔒 ' : ''}Settings
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => void signOut().then(() => navigate('/login', { replace: true }))}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-500/15"
              >
                <LogoutIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-sky-600/15 px-3 py-1 text-xs font-bold text-sky-600 hover:bg-sky-600/25"
              >
                <span>Sign In</span>
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {user ? (
              <div
                title="Live active session time"
                className="glass-surface-elevated text-primary-ink hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold xl:flex tabular-nums"
              >
                <span>⏱</span>
                <span>{formatDurationCompact(sessionElapsedSeconds)}</span>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Quick search command bar"
              className="glass-surface-elevated spring-press text-secondary-ink hidden h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold xl:flex"
            >
              ⌘K
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="glass-surface-elevated spring-press text-primary-ink relative flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold"
            >
              <span>🔔</span>
              <span>Alerts</span>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => navigate('/report')}
              className="spring-press flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-sky-600/30"
            >
              <CameraIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{!user ? '🔒 Report' : 'Report'}</span>
            </button>
          </div>
        </div>

        {/* Destination Search + Filter Pills + Alerts centered below desktop nav bar */}
        <div className="lg:mx-auto lg:max-w-2xl">
        {/* Destination Search Input */}
        <div className="pointer-events-auto">
          <DestinationSearch
            selectedDestination={destination}
            onSelectDestination={handleSelectDestination}
            onClearDestination={handleClearRoute}
          />
        </div>

        {/* Horizontal Filter Pills */}
        <div className="pointer-events-auto mt-2 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(
            [
              { id: 'all', label: `All (${reports.length})` },
              { id: 'blockage', label: '🚧 Blockages' },
              { id: 'cleanliness', label: '🧹 Cleanliness' },
            ] as const
          ).map((chip) => {
            const active = pinFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setPinFilter(chip.id)}
                className={`spring-press min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'glass-surface-elevated text-primary-ink'
                }`}
              >
                {chip.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowOffers((prev) => !prev)}
            className={`spring-press min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition ${
              showOffers
                ? 'bg-amber-500 text-white'
                : 'glass-surface-elevated text-primary-ink'
            }`}
          >
            🏪 Offers
          </button>
        </div>

        {/* Install Tip + Shop Offer + Notices + Stacked 1km Proximity Alerts */}
        <div className="pointer-events-auto mt-1">
          <InstallAppBanner />
          {showOffers ? <ShopOfferBanner offer={nearestOffer} /> : null}
          {sharedGeo.permissionDenied || reportsError ? (
            <div className="glass-surface-elevated mt-2 rounded-2xl px-3.5 py-2 text-xs font-medium text-slate-800">
              {reportsError ?? 'GPS permission blocked — centered on demo district.'}
            </div>
          ) : null}
          <AlertBanner
            alerts={headingAlerts}
            alert={
              nearbyAlert && headingAlerts.some((a) => a.id === nearbyAlert.report.id)
                ? null
                : nearbyAlert
            }
            userPosition={sharedGeo.position ?? userLocation}
            hasActiveRoute={Boolean(destination)}
            onReroute={handleReroute}
            onDismiss={(id) => {
              if (id) dismissHeadingAlert(id);
              if (!id || nearbyAlert?.report.id === id) {
                setNearbyAlert(null);
              }
            }}
          />
        </div>
        </div>
      </header>

      {/* Right-Edge Thumb Controls (44px+ Tap Targets) */}
      <div className="pointer-events-auto absolute right-3 top-56 z-30 flex flex-col gap-2 lg:top-44">
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Center on GPS"
          className="glass-surface-elevated spring-press flex h-11 w-11 items-center justify-center rounded-full text-base shadow-lg"
        >
          🎯
        </button>

        <button
          type="button"
          onClick={() => setMode((m) => (m === 'emergency' ? 'normal' : 'emergency'))}
          aria-label="Toggle emergency routing mode"
          className={`spring-press flex h-11 w-11 items-center justify-center rounded-full text-base shadow-lg transition ${
            mode === 'emergency'
              ? 'bg-rose-600 text-white'
              : 'glass-surface-elevated text-slate-900'
          }`}
        >
          🚨
        </button>

        {notifPerm !== 'granted' ? (
          <button
            type="button"
            onClick={handleEnableNotifications}
            aria-label="Enable OS notification alerts"
            title="Enable OS notification bar alerts"
            className="glass-surface-elevated spring-press flex h-11 w-11 items-center justify-center rounded-full text-base shadow-lg"
          >
            📲
          </button>
        ) : null}
      </div>

      {/* Dock-Safe Bottom Sheets (Positioned above the Floating Mobile Dock) */}
      {selectedReport ? (
        <div className="pointer-events-auto fixed inset-x-0 bottom-[84px] z-40 mx-auto max-w-xl px-3 lg:bottom-4">
          <ReportBottomSheet
            report={selectedReport}
            onClose={() => setSelectedReport(null)}
          />
        </div>
      ) : destination && scoredRoutes.length > 0 ? (
        <div className="pointer-events-auto fixed inset-x-0 bottom-[84px] z-30 mx-auto max-w-xl px-3 lg:bottom-4">
          <RouteSummary
            routes={scoredRoutes}
            reports={reports}
            origin={userLocation}
            destination={{ lat: destination.lat, lng: destination.lng }}
            mode={mode}
            watchingRoute={watchingRoute}
            destinationName={destination.display_name.split(',')[0] ?? 'Destination'}
            onToggleMode={(nextMode) => setMode(nextMode)}
            onWatchRoute={(route) => void handleWatchRoute(route)}
            onClearRoute={handleClearRoute}
          />
        </div>
      ) : nearbyPromptCandidate ? (
        <div className="pointer-events-auto fixed inset-x-0 bottom-[84px] z-30 mx-auto max-w-md px-3 lg:bottom-4">
          <StillThereCard
            report={nearbyPromptCandidate.report}
            distanceMeters={nearbyPromptCandidate.distance}
            onVoted={(reportId, vote) => {
              setVotedOrDismissedIds((prev) => [...prev, reportId]);
              pushToast(
                vote === 'cleared'
                  ? 'Marked cleared — thank you!'
                  : 'Confirmed still active on road',
                'success',
              );
            }}
            onDismiss={() =>
              setVotedOrDismissedIds((prev) => [
                ...prev,
                nearbyPromptCandidate.report.id,
              ])
            }
          />
        </div>
      ) : null}

      {/* Educational Prototype Disclaimer Pill when no bottom sheet is obscuring it */}
      {!selectedReport && !(destination && scoredRoutes.length > 0) && !nearbyPromptCandidate ? (
        <div className="pointer-events-none fixed bottom-[84px] left-3 z-20 hidden sm:block lg:bottom-3">
          <div className="glass-surface text-secondary-ink rounded-full px-3 py-1 text-[10px] font-medium">
            Educational Prototype • Not emergency dispatch
          </div>
        </div>
      ) : null}

      <NotificationCenterSheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        userPosition={sharedGeo.position ?? userLocation}
        onPermissionChange={setNotifPerm}
        onRerouteTo={(lat, lng, label) => {
          setDestination({
            place_id: Date.now(),
            display_name: label,
            lat,
            lng,
          });
          void loadRoutesForCoords({ lat, lng });
        }}
      />
    </div>
  );
}
