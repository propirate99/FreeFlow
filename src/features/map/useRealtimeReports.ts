import { useCallback, useEffect, useRef, useState } from 'react';
import { getDemoReports, subscribeDemoReports } from '../../core/demoStore';
import { isSupabaseConfigured, makeUniqueChannelName, supabase } from '../../core/supabase';
import type { Department, Report, ReportRow } from '../../core/types';

interface UseRealtimeReportsOptions {
  onReportInserted?: (report: Report) => void;
}

export function useRealtimeReports(options?: UseRealtimeReportsOptions) {
  const [reports, setReports] = useState<Report[]>(() =>
    isSupabaseConfigured
      ? []
      : getDemoReports().filter((item) => item.status !== 'resolved'),
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const onInsertRef = useRef(options?.onReportInserted);
  onInsertRef.current = options?.onReportInserted;

  const prevIdsRef = useRef<Set<string>>(new Set(reports.map((r) => r.id)));

  const fetchActiveReports = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      const activeDemo = getDemoReports().filter((item) => item.status !== 'resolved');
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
      .neq('status', 'resolved')
      .order('created_at', { ascending: false });

    if (fetchError) {
      const msg = fetchError.message.toLowerCase();
      if (
        fetchError.code === 'PGRST205' ||
        msg.includes('schema cache') ||
        msg.includes('does not exist') ||
        msg.includes('failed to fetch')
      ) {
        const activeDemo = getDemoReports().filter((item) => item.status !== 'resolved');
        setReports(activeDemo);
        prevIdsRef.current = new Set(activeDemo.map((r) => r.id));
      }
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const activeList = ((data ?? []) as Report[]).filter(
      (item) => item.status !== 'resolved',
    );
    setReports(activeList);
    prevIdsRef.current = new Set(activeList.map((r) => r.id));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      const activeInitial = getDemoReports().filter((item) => item.status !== 'resolved');
      setReports(activeInitial);
      prevIdsRef.current = new Set(activeInitial.map((r) => r.id));
      setLoading(false);

      const unsubscribeDemo = subscribeDemoReports(() => {
        const nextActive = getDemoReports().filter((item) => item.status !== 'resolved');
        const newlyAdded = nextActive.filter((r) => !prevIdsRef.current.has(r.id));
        prevIdsRef.current = new Set(nextActive.map((r) => r.id));
        setReports(nextActive);
        newlyAdded.forEach((added) => onInsertRef.current?.(added));
      });
      return unsubscribeDemo;
    }

    void fetchActiveReports();

    const channel = supabase
      .channel(makeUniqueChannelName('live-map-reports'))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        async (payload) => {
          const inserted = payload.new as ReportRow;
          if (inserted.status === 'resolved' || !supabase) return;

          const { data } = await supabase
            .from('reports_view')
            .select('*')
            .eq('id', inserted.id)
            .single();

          if (!data) return;
          const viewReport = data as Report;
          if (viewReport.status === 'resolved') return;

          setReports((prev) => {
            const exists = prev.some((item) => item.id === viewReport.id);
            if (exists) return prev;
            return [viewReport, ...prev];
          });
          prevIdsRef.current.add(viewReport.id);
          onInsertRef.current?.(viewReport);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        (payload) => {
          const updated = payload.new as ReportRow;
          if (updated.status === 'resolved') {
            setReports((prev) => prev.filter((item) => item.id !== updated.id));
            prevIdsRef.current.delete(updated.id);
            return;
          }

          setReports((prev) =>
            prev.map((item) => {
              if (item.id !== updated.id) return item;
              return {
                ...item,
                severity: updated.severity ?? item.severity,
                ai_description: updated.ai_description ?? item.ai_description,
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
