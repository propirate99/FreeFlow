import { useCallback, useEffect, useRef, useState } from 'react';
import { getCategoryMeta } from '../../config/categories';
import { getDemoReports, subscribeDemoReports } from '../../core/demoStore';
import { eventBus } from '../../core/eventBus';
import {
  computeBearingDegrees,
  haversineDistanceMeters,
  isWithinHeadingCone,
} from '../../core/geo';
import { isSupabaseConfigured, makeUniqueChannelName, supabase } from '../../core/supabase';
import type { CategoryId, LatLng, Report, ReportRow } from '../../core/types';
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

const ALERT_RADIUS_METERS = 1000;
const AUTO_DISMISS_MS = 8000;

export function useNearbyAlerts(
  userPosition: LatLng | null,
  userHeading: number | null = null,
) {
  const [alerts, setAlerts] = useState<NearbyAlertItem[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const posRef = useRef<LatLng | null>(userPosition);
  const headingRef = useRef<number | null>(userHeading);
  posRef.current = userPosition;
  headingRef.current = userHeading;

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const evaluateIncomingReport = useCallback(
    (report: Report) => {
      if (report.status === 'resolved' || report.status === 'rejected') return;
      if (seenIdsRef.current.has(report.id)) return;
      seenIdsRef.current.add(report.id);

      eventBus.emit('report:created', report);

      const origin = posRef.current;
      if (!origin) return;

      const reportPos: LatLng = { lat: report.lat, lng: report.lng };
      const distance = haversineDistanceMeters(origin, reportPos);
      if (distance > ALERT_RADIUS_METERS) return;

      let aheadMatch = false;
      const heading = headingRef.current;
      if (heading !== null && !Number.isNaN(heading)) {
        const bearing = computeBearingDegrees(origin, reportPos);
        if (!isWithinHeadingCone(heading, bearing, 60)) {
          return;
        }
        aheadMatch = true;
      }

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
      void pushSystemNotificationBar({
        title: `${meta.emoji} ${meta.label} ${Math.round(distance)} m ahead`,
        body: report.ai_description ?? `Severity S${report.severity}/5 reported nearby. Tap FreeFlow to reroute.`,
        tag: `freeflow-alert-${report.id}`,
      });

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
      // Seed existing IDs so only newly submitted/simulated reports trigger alert banners
      getDemoReports().forEach((r) => seenIdsRef.current.add(r.id));
      return subscribeDemoReports(() => {
        getDemoReports().forEach((r) => evaluateIncomingReport(r));
      });
    }

    const channel = supabase
      .channel(makeUniqueChannelName('nearby-report-alerts'))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        async (payload) => {
          const inserted = payload.new as ReportRow;
          if (!supabase || seenIdsRef.current.has(inserted.id)) return;

          const { data } = await supabase
            .from('reports_view')
            .select('*')
            .eq('id', inserted.id)
            .single();

          if (data) {
            evaluateIncomingReport(data as Report);
          }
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
