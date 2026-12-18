import { useCallback, useEffect, useRef, useState } from 'react';
import { getDemoReports, subscribeDemoReports } from '../../core/demoStore';
import { isReportVerifiedActive } from '../../core/reportStatus';
import { isSupabaseConfigured, makeUniqueChannelName, supabase } from '../../core/supabase';
import type { CategoryId, Department, Report, ReportRow } from '../../core/types';

interface UseRealtimeReportsOptions {
  onReportInserted?: (report: Report) => void;
}

export function useRealtimeReports(options?: UseRealtimeReportsOptions) {
  const [reports, setReports] = useState<Report[]>(() =>
    isSupabaseConfigured ? [] : getDemoReports().filter(isReportVerifiedActive),
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const onInsertRef = useRef(options?.onReportInserted);
  onInsertRef.current = options?.onReportInserted;

  const prevIdsRef = useRef<Set<string>>(new Set(reports.map((r) => r.id)));

  const fetchActiveReports = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      const activeDemo = getDemoReports().filter(isReportVerifiedActive);
      setReports(activeDemo);
      prevIdsRef.current = new Set(activeDemo.map((r) => r.id));
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from('reports_view')
      .select('*')
      .not('status', 'in', '(resolved,rejected,pending_ai)')
      .order('created_at', { ascending: false });

    if (fetchError) {
      const msg = fetchError.message.toLowerCase();
      if (
        fetchError.code === 'PGRST205' ||
        msg.includes('schema cache') ||
        msg.includes('does not exist') ||
        msg.includes('failed to fetch')
      ) {
        const activeDemo = getDemoReports().filter(isReportVerifiedActive);
        setReports(activeDemo);
        prevIdsRef.current = new Set(activeDemo.map((r) => r.id));
      }
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const activeList = ((data ?? []) as Report[]).filter(isReportVerifiedActive);
    setReports(activeList);
    prevIdsRef.current = new Set(activeList.map((r) => r.id));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      const activeInitial = getDemoReports().filter(isReportVerifiedActive);
      setReports(activeInitial);
      prevIdsRef.current = new Set(activeInitial.map((r) => r.id));
      setLoading(false);

      const unsubscribeDemo = subscribeDemoReports(() => {
        const nextActive = getDemoReports().filter(isReportVerifiedActive);
        const newlyVerified = nextActive.filter((r) => !prevIdsRef.current.has(r.id));
        prevIdsRef.current = new Set(nextActive.map((r) => r.id));
        setReports(nextActive);
        newlyVerified.forEach((added) => onInsertRef.current?.(added));
      });
      return unsubscribeDemo;
    }

    void fetchActiveReports();

    const addVerifiedReportFromView = async (reportId: string, notifyIfNew: boolean) => {
      if (!supabase) return;
      const { data } = await supabase
        .from('reports_view')
        .select('*')
        .eq('id', reportId)
        .maybeSingle();

      if (!data) return;
      const viewReport = data as Report;
      if (!isReportVerifiedActive(viewReport)) return;

      const wasPresent = prevIdsRef.current.has(viewReport.id);
      prevIdsRef.current.add(viewReport.id);

      setReports((prev) => {
        const exists = prev.some((item) => item.id === viewReport.id);
        if (exists) {
          return prev.map((item) => (item.id === viewReport.id ? viewReport : item));
        }
        return [viewReport, ...prev];
      });

      if (notifyIfNew && !wasPresent) {
        onInsertRef.current?.(viewReport);
      }
    };

    const channel = supabase
      .channel(makeUniqueChannelName('live-map-reports'))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        async (payload) => {
          const inserted = payload.new as ReportRow;
          // Hold unverified pending_ai & rejected captures off the live map
          if (!isReportVerifiedActive(inserted)) return;
          await addVerifiedReportFromView(inserted.id, true);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        async (payload) => {
          const updated = payload.new as ReportRow;
          if (!isReportVerifiedActive(updated)) {
            setReports((prev) => prev.filter((item) => item.id !== updated.id));
            prevIdsRef.current.delete(updated.id);
            return;
          }

          // Newly verified from pending_ai -> open: fetch from view and surface on map + alerts
          if (!prevIdsRef.current.has(updated.id)) {
            await addVerifiedReportFromView(updated.id, true);
            return;
          }

          setReports((prev) =>
            prev.map((item) => {
              if (item.id !== updated.id) return item;
              return {
                ...item,
                category: (updated.category as CategoryId) ?? item.category,
                type: updated.type ?? item.type,
                severity: updated.severity ?? item.severity,
                confidence: updated.confidence ?? item.confidence,
                lanes_blocked: updated.lanes_blocked ?? item.lanes_blocked,
                extent: updated.extent ?? item.extent,
                likely_temporary: updated.likely_temporary ?? item.likely_temporary,
                needs_confirmation: updated.needs_confirmation ?? item.needs_confirmation,
                expires_at: updated.expires_at ?? item.expires_at,
                last_confirmed_at: updated.last_confirmed_at ?? item.last_confirmed_at,
                confirm_count: updated.confirm_count ?? item.confirm_count,
                deny_count: updated.deny_count ?? item.deny_count,
                verified: updated.verified ?? item.verified,
                resolution_source: updated.resolution_source ?? item.resolution_source,
                tile_key: updated.tile_key ?? item.tile_key,
                ai_description: updated.ai_description ?? item.ai_description,
                ai_status: updated.ai_status ?? item.ai_status,
                contains_person: updated.contains_person ?? item.contains_person,
                person_is_main_subject:
                  updated.person_is_main_subject ?? item.person_is_main_subject,
                image_url:
                  updated.contains_person === true
                    ? null
                    : updated.image_url !== undefined
                      ? updated.image_url
                      : item.image_url,
                road_blocked: updated.road_blocked ?? item.road_blocked,
                alert_radius_m: updated.alert_radius_m ?? item.alert_radius_m,
                analyzed_at: updated.analyzed_at ?? item.analyzed_at,
                notified_at: updated.notified_at ?? item.notified_at,
                cluster_count: updated.cluster_count ?? item.cluster_count,
                priority: updated.priority ?? item.priority,
                department: (updated.department as Department | null) ?? item.department,
                status: updated.status ?? item.status,
                assigned_at: updated.assigned_at ?? item.assigned_at,
                resolved_at: updated.resolved_at ?? item.resolved_at,
              };
            }),
          );
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [fetchActiveReports]);

  return {
    reports,
    loading,
    error,
    refresh: fetchActiveReports,
  };
}
