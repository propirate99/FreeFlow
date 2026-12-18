import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getDemoReports,
  subscribeDemoReports,
  updateDemoDepartment,
  updateDemoStatus,
} from '../../core/demoStore';
import { isSupabaseConfigured, makeUniqueChannelName, supabase } from '../../core/supabase';
import type { CategoryId, Department, Report, ReportRow, ReportStatus } from '../../core/types';

function sortReports(list: Report[]): Report[] {
  return [...list].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export function useAdminReports() {
  const [reports, setReports] = useState<Report[]>(() =>
    isSupabaseConfigured ? [] : getDemoReports(),
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const reportsRef = useRef<Report[]>(reports);

  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);

  const fetchReports = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setReports(sortReports(getDemoReports()));
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from('reports_view')
      .select('*')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false });

    if (fetchError) {
      const msg = fetchError.message.toLowerCase();
      if (
        fetchError.code === 'PGRST205' ||
        msg.includes('schema cache') ||
        msg.includes('does not exist') ||
        msg.includes('failed to fetch')
      ) {
        setReports(sortReports(getDemoReports()));
      }
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    setReports(sortReports((data ?? []) as Report[]));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setReports(sortReports(getDemoReports()));
      setLoading(false);
      const unsubDemo = subscribeDemoReports(() => {
        setReports(sortReports(getDemoReports()));
      });
      return unsubDemo;
    }

    void fetchReports();

    const channel = supabase
      .channel(makeUniqueChannelName('admin-reports-realtime'))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        async (payload) => {
          const inserted = payload.new as ReportRow;
          if (!supabase) return;
          const { data } = await supabase
            .from('reports_view')
            .select('*')
            .eq('id', inserted.id)
            .single();

          if (data) {
            const viewRow = data as Report;
            setReports((prev) => {
              const withoutDup = prev.filter((item) => item.id !== viewRow.id);
              return sortReports([viewRow, ...withoutDup]);
            });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        (payload) => {
          const updated = payload.new as ReportRow;
          setReports((prev) =>
            sortReports(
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
                  is_real: updated.is_real ?? item.is_real,
                  road_blocked: updated.road_blocked ?? item.road_blocked,
                  ai_description: updated.ai_description ?? item.ai_description,
                  ai_source: updated.ai_source ?? item.ai_source,
                  ai_status: updated.ai_status ?? item.ai_status,
                  analyzed_at: updated.analyzed_at ?? item.analyzed_at,
                  notified_at: updated.notified_at ?? item.notified_at,
                  alert_radius_m: updated.alert_radius_m ?? item.alert_radius_m,
                  cluster_count: updated.cluster_count ?? item.cluster_count,
                  priority: updated.priority ?? item.priority,
                  department: (updated.department as Department | null) ?? item.department,
                  status: updated.status ?? item.status,
                  assigned_at: updated.assigned_at ?? item.assigned_at,
                  resolved_at: updated.resolved_at ?? item.resolved_at,
                  after_image_url: updated.after_image_url ?? item.after_image_url,
                  payout_status: updated.payout_status ?? item.payout_status,
                };
              }),
            ),
          );
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [fetchReports]);

  const assignDepartment = useCallback(
    async (reportId: string, department: Department): Promise<boolean> => {
      const assignedAt = new Date().toISOString();
      const snapshot = reportsRef.current;

      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, department, status: 'assigned', assigned_at: assignedAt }
            : r,
        ),
      );

      if (!isSupabaseConfigured || !supabase) {
        updateDemoDepartment(reportId, department);
        return true;
      }

      const { error: updateError } = await supabase
        .from('reports')
        .update({
          department,
          status: 'assigned',
          assigned_at: assignedAt,
        })
        .eq('id', reportId);

      if (updateError) {
        setReports(snapshot);
        setError(`Could not assign department: ${updateError.message}`);
        return false;
      }

      return true;
    },
    [],
  );

  const updateStatus = useCallback(
    async (reportId: string, status: ReportStatus): Promise<boolean> => {
      const resolvedAt = status === 'resolved' ? new Date().toISOString() : null;
      const snapshot = reportsRef.current;

      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status,
                resolved_at: status === 'resolved' ? resolvedAt : r.resolved_at,
              }
            : r,
        ),
      );

      if (!isSupabaseConfigured || !supabase) {
        updateDemoStatus(reportId, status);
        return true;
      }

      const patch: { status: ReportStatus; resolved_at?: string | null } = { status };
      if (status === 'resolved') {
        patch.resolved_at = resolvedAt;
      }

      const { error: updateError } = await supabase
        .from('reports')
        .update(patch)
        .eq('id', reportId);

      if (updateError) {
        setReports(snapshot);
        setError(`Could not update status: ${updateError.message}`);
        return false;
      }

      return true;
    },
    [],
  );

  const resolveOptimistic = useCallback(
    (reportId: string, afterUrl: string | null): (() => void) => {
      const resolvedAt = new Date().toISOString();
      const snapshot = reportsRef.current;

      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: 'resolved',
                resolved_at: resolvedAt,
                after_image_url: afterUrl ?? r.after_image_url ?? null,
                payout_status: 'paid',
              }
            : r,
        ),
      );

      return () => {
        setReports(snapshot);
        setError('Could not confirm resolution in database; changes reverted.');
      };
    },
    [],
  );

  return {
    reports,
    loading,
    error,
    refresh: fetchReports,
    assignDepartment,
    updateStatus,
    resolveOptimistic,
  };
}
