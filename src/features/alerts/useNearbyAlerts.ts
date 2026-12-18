import { useCallback, useEffect, useRef, useState } from 'react';
import { getCategoryMeta } from '../../config/categories';
import { getDemoReports, subscribeDemoReports } from '../../core/demoStore';
import { eventBus } from '../../core/eventBus';
import { haversineDistanceMeters } from '../../core/geo';
import { isReportVerifiedActive } from '../../core/reportStatus';
import { isSupabaseConfigured, makeUniqueChannelName, supabase } from '../../core/supabase';
import { neighbourKeys, tileKey, tileOf } from '../../core/tiles';
import type {
  AreaNotificationRow,
  CategoryId,
  LatLng,
  Report,
  ReportRow,
} from '../../core/types';
import { getStoredConsent } from '../privacy/PrivacyConsentModal';
import { alertRadiusM, isAhead } from './range';
import { pushSystemNotificationBar } from './systemNotification';

export interface NearbyAlert {
  report: Report;
  distanceMeters: number;
}

export interface NearbyAlertItem {
  id: string;
  category: CategoryId;
  severity: number;
  distance: number;
  lat: number;
  lng: number;
  ai_description: string | null;
  aheadMatch: boolean;
}

const DEFAULT_ALERT_RADIUS_METERS = 1000;
const AUTO_DISMISS_MS = 8000;
const MAX_ALERTS_PER_10_MIN = 3;
const RATE_WINDOW_MS = 10 * 60_000;

function speakAlert(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech synthesis unavailable or blocked
  }
}

export function useNearbyAlerts(
  userPosition: LatLng | null,
  userHeading: number | null = null,
  userSpeedMps: number = 0,
) {
  const [alerts, setAlerts] = useState<NearbyAlertItem[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const alertTimestampsRef = useRef<number[]>([]);

  const posRef = useRef<LatLng | null>(userPosition);
  const headingRef = useRef<number | null>(userHeading);
  const speedRef = useRef<number>(userSpeedMps);
  posRef.current = userPosition;
  headingRef.current = userHeading;
  speedRef.current = userSpeedMps;

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const evaluateIncomingReport = useCallback(
    (report: Report, overrideRadiusMeters?: number) => {
      if (!isReportVerifiedActive(report)) return;
      if (seenIdsRef.current.has(report.id)) return;
      seenIdsRef.current.add(report.id);

      // Alert only verified or high-confidence incidents once trust metadata is populated
      const hasTrustFields =
        typeof report.verified === 'boolean' ||
        typeof report.confidence === 'number';
      const trusted =
        !hasTrustFields ||
        report.verified === true ||
        (report.confidence ?? 0) >= 0.7 ||
        report.cluster_count >= 2;
      if (!trusted) return;

      eventBus.emit('report:created', report);

      const consent = getStoredConsent();
      if (!consent.notifications) return;

      const origin = posRef.current;
      if (!origin) return;

      // 3x3 ~1.1 km tile check before computing distance
      const userTiles = neighbourKeys(origin.lat, origin.lng);
      const [rx, ry] = tileOf(report.lat, report.lng);
      const reportTile = report.tile_key ?? tileKey(rx, ry);
      if (!userTiles.includes(reportTile)) return;

      const reportPos: LatLng = { lat: report.lat, lng: report.lng };
      const distance = haversineDistanceMeters(origin, reportPos);
      const speedRadius = alertRadiusM(speedRef.current, report.severity);
      const acceptableRadius = Math.max(
        overrideRadiusMeters ?? report.alert_radius_m ?? DEFAULT_ALERT_RADIUS_METERS,
        speedRadius,
      );
      if (distance > acceptableRadius) return;

      if (!isAhead({ ...origin, heading: headingRef.current }, reportPos, 60)) {
        return;
      }

      // Cap alerts at max 3 per 10 minutes
      const now = Date.now();
      alertTimestampsRef.current = alertTimestampsRef.current.filter(
        (ts) => now - ts < RATE_WINDOW_MS,
      );
      if (alertTimestampsRef.current.length >= MAX_ALERTS_PER_10_MIN) {
        return;
      }
      alertTimestampsRef.current.push(now);

      const aheadMatch =
        headingRef.current !== null && !Number.isNaN(headingRef.current);

      const nextAlert: NearbyAlertItem = {
        id: report.id,
        category: report.category,
        severity: report.severity,
        distance,
        lat: report.lat,
        lng: report.lng,
        ai_description: report.ai_description,
        aheadMatch,
      };

      setAlerts((prev) => [nextAlert, ...prev]);

      const meta = getCategoryMeta(report.category);
      const distRounded = Math.round(distance);
      void pushSystemNotificationBar({
        title: `${meta.emoji} ${meta.label} ${distRounded} m ahead`,
        body:
          report.ai_description ??
          `Severity S${report.severity}/5 reported nearby. Tap FreeFlow to reroute.`,
        tag: `freeflow-alert-${report.id}`,
        origin,
        reportLocation: reportPos,
        urgent: report.severity >= 4,
      });

      speakAlert(`Caution: ${meta.label} ${distRounded} meters ahead.`);

      if ('vibrate' in navigator) {
        navigator.vibrate(180);
      }

      window.setTimeout(() => {
        dismissAlert(report.id);
      }, AUTO_DISMISS_MS);
    },
    [dismissAlert],
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      getDemoReports()
        .filter(isReportVerifiedActive)
        .forEach((r) => seenIdsRef.current.add(r.id));
      return subscribeDemoReports(() => {
        getDemoReports().forEach((r) => evaluateIncomingReport(r));
      });
    }

    const fetchAndEvaluate = async (reportId: string, overrideRadius?: number) => {
      if (!supabase || seenIdsRef.current.has(reportId)) return;
      const { data } = await supabase
        .from('reports_view')
        .select('*')
        .eq('id', reportId)
        .maybeSingle();

      if (data) {
        evaluateIncomingReport(data as Report, overrideRadius);
      }
    };

    const channel = supabase
      .channel(makeUniqueChannelName('nearby-report-alerts'))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        async (payload) => {
          const inserted = payload.new as ReportRow;
          if (!isReportVerifiedActive(inserted)) return;
          await fetchAndEvaluate(inserted.id, inserted.alert_radius_m);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        async (payload) => {
          const updated = payload.new as ReportRow;
          if (!isReportVerifiedActive(updated)) return;
          await fetchAndEvaluate(updated.id, updated.alert_radius_m);
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'area_notifications' },
        async (payload) => {
          const notif = payload.new as AreaNotificationRow;
          await fetchAndEvaluate(notif.report_id, notif.radius_m);
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [evaluateIncomingReport]);

  return {
    alerts,
    dismissAlert,
  };
}
