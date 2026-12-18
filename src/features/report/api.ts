import { getCategoryMeta } from '../../config/categories';
import { addDemoReport, updateDemoReport } from '../../core/demoStore';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type {
  CategoryId,
  LanesBlocked,
  Report,
  SubmitReportInput,
  SubmitReportResult,
} from '../../core/types';
import { validateAndClampAssessment } from './aiValidation';
import { getClientId, sha256 } from './hash';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not convert captured photo.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read photo blob.'));
    reader.readAsDataURL(blob);
  });
}

export async function blobToBase64Payload(blob: Blob): Promise<string> {
  const dataUrl = await blobToDataUrl(blob);
  return dataUrl.replace(/^data:image\/[\w.+-]+;base64,/i, '');
}

export async function uploadImage(
  blob: Blob,
  userId = 'citizen-anon',
): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    return blobToDataUrl(blob);
  }

  const filePath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from('report-images')
    .upload(filePath, blob, {
      contentType: 'image/jpeg',
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Image upload failed: ${uploadError.message}`);
  }

  const { data } = supabase.storage
    .from('report-images')
    .getPublicUrl(filePath);

  return data.publicUrl;
}

export interface SaveRawReportInput {
  blob?: Blob;
  image_url: string;
  image_base64?: string;
  lat: number;
  lng: number;
  accuracy: number;
  category?: CategoryId | null;
  user_lanes_blocked?: LanesBlocked;
  image_hash?: string;
  client_id?: string;
  user_id?: string | null;
}

interface SaveReportEdgeResponse extends Partial<Report> {
  report?: Partial<Report> & { id?: string };
  id?: string;
}

export async function saveReportAsync(
  input: SaveRawReportInput,
): Promise<SubmitReportResult> {
  const fallbackCategory: CategoryId = input.category ?? 'damage';
  const categoryMeta = getCategoryMeta(fallbackCategory);
  const image_hash =
    input.image_hash ?? (input.blob ? await sha256(input.blob) : undefined);
  const client_id = input.client_id ?? getClientId();
  let resolvedUserId = input.user_id ?? null;
  if (!resolvedUserId && isSupabaseConfigured && supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      resolvedUserId = sessionData.session?.user?.id ?? null;
    } catch {
      resolvedUserId = null;
    }
  }

  // Demo Mode: save immediately as 'pending_ai', then complete background AI analysis after ~2.8s
  if (!isSupabaseConfigured || !supabase) {
    const reportId = `rep-${Date.now().toString(36)}`;
    const pendingReport: Report = {
      id: reportId,
      user_id: resolvedUserId,
      image_url: input.image_url,
      image_hash: image_hash ?? null,
      client_id,
      lat: input.lat,
      lng: input.lng,
      gps_accuracy: input.accuracy,
      category: fallbackCategory,
      type: categoryMeta.type,
      lanes_blocked: input.user_lanes_blocked ?? 'unknown',
      confidence: 0.5,
      needs_confirmation: true,
      severity: 3,
      ai_description: 'Captured — queued for background AI categorization.',
      ai_status: 'pending',
      user_hint_category: input.category ?? null,
      cluster_count: 1,
      priority: 0,
      department: null,
      status: 'pending_ai',
      created_at: new Date().toISOString(),
      assigned_at: null,
      resolved_at: null,
    };

    addDemoReport(pendingReport);

    window.setTimeout(() => {
      const analyzedMeta = getCategoryMeta(fallbackCategory);
      const nowIso = new Date().toISOString();
      const expectedAiLanes: LanesBlocked =
        analyzedMeta.type === 'cleanliness' ? 'none' : 'partial';
      const assessed = validateAndClampAssessment(
        {
          category: analyzedMeta.id,
          type: analyzedMeta.type,
          lanes_blocked: expectedAiLanes,
          extent: 'medium',
          severity: analyzedMeta.weight,
          confidence: 0.8,
          is_real_scene: true,
          likely_temporary: analyzedMeta.id === 'event' || analyzedMeta.id === 'accident',
          needs_confirmation: false,
          description: `AI verified (${analyzedMeta.label}) — routed to ${analyzedMeta.department}.`,
        },
        input.user_lanes_blocked,
        'mock',
      );
      const shouldRejectDemo =
        !assessed.is_real_scene ||
        assessed.person_is_main_subject ||
        assessed.confidence < 0.45;
      updateDemoReport(reportId, {
        ai_status: shouldRejectDemo ? 'rejected' : 'completed',
        status: shouldRejectDemo ? 'rejected' : 'open',
        is_real: !shouldRejectDemo,
        contains_person: assessed.contains_person || assessed.person_is_main_subject,
        person_is_main_subject: assessed.person_is_main_subject,
        ...(shouldRejectDemo ? { image_url: null } : {}),
        category: assessed.category,
        type: assessed.type,
        lanes_blocked: assessed.lanes_blocked,
        extent: assessed.extent,
        confidence: assessed.confidence,
        likely_temporary: assessed.likely_temporary,
        needs_confirmation: assessed.needs_confirmation,
        verified: assessed.confidence >= 0.7 && !assessed.needs_confirmation,
        last_confirmed_at: nowIso,
        severity: assessed.severity,
        department: analyzedMeta.department,
        priority: assessed.severity * 16 + 10,
        road_blocked: assessed.road_blocked,
        reward_points: 25,
        worker_payout_inr: 200 + assessed.severity * 150,
        ai_source: assessed.ai_source,
        ai_description: assessed.description,
        analyzed_at: nowIso,
        notified_at: nowIso,
        alert_radius_m: assessed.severity >= 4 ? 1500 : 1000,
      });
    }, 2800);

    return { report: pendingReport, source: 'demo' };
  }

  const image_base64 =
    input.image_base64 ??
    (input.blob ? await blobToBase64Payload(input.blob) : undefined);

  // 1. Save-first Edge Function (202 Accepted in ms; runs Gemini Vision + 1 km alert fanout in waitUntil)
  try {
    const { data, error } = await supabase.functions.invoke<SaveReportEdgeResponse>(
      'save-report',
      {
        body: {
          image_url: input.image_url,
          image_base64,
          lat: input.lat,
          lng: input.lng,
          accuracy: input.accuracy,
          category: input.category ?? null,
          user_lanes_blocked: input.user_lanes_blocked ?? 'unknown',
          image_hash,
          client_id,
          user_id: resolvedUserId,
        },
      },
    );

    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      if (status === 409) {
        throw new Error(
          'This exact photo has already been submitted. Please take a new live photo.',
        );
      }
      if (status === 429) {
        throw new Error(
          'You have sent 5 reports in the last 10 minutes. Please wait briefly before reporting again.',
        );
      }
      if (status === 400) {
        throw new Error(
          'GPS signal accuracy must be within 100 m. Move outdoors and retry.',
        );
      }
    }

    if (!error && data) {
      const returned = data.report ?? data;
      const report: Report = {
        id: returned.id ?? `saved-${Date.now()}`,
        image_url: input.image_url,
        image_hash: image_hash ?? returned.image_hash ?? null,
        client_id,
        lat: input.lat,
        lng: input.lng,
        gps_accuracy: input.accuracy,
        category: fallbackCategory,
        type: categoryMeta.type,
        severity: returned.severity ?? 3,
        ai_description:
          returned.ai_description ?? 'Saved — queued for background AI analysis.',
        ai_status: returned.ai_status ?? 'pending',
        user_hint_category: input.category ?? null,
        cluster_count: returned.cluster_count ?? 1,
        priority: returned.priority ?? 0,
        department: returned.department ?? null,
        status: returned.status ?? 'pending_ai',
        created_at: returned.created_at ?? new Date().toISOString(),
        assigned_at: returned.assigned_at ?? null,
        resolved_at: returned.resolved_at ?? null,
      };
      return { report, source: 'edge-function' };
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('already been submitted') ||
        err.message.includes('5 reports') ||
        err.message.includes('100 m'))
    ) {
      throw err;
    }
    // Network / Edge Function unavailability falls through to direct Postgres save
  }

  // 2. Fallback direct save if save-report edge worker is offline/unreachable
  const { data: inserted, error: insertError } = await supabase
    .from('reports')
    .insert({
      user_id: resolvedUserId,
      image_url: input.image_url,
      image_hash: image_hash ?? null,
      client_id,
      geom: `SRID=4326;POINT(${input.lng} ${input.lat})`,
      gps_accuracy: input.accuracy,
      category: fallbackCategory,
      type: categoryMeta.type,
      user_hint_category: input.category ?? null,
      severity: 3,
      department: categoryMeta.department,
      ai_status: 'failed',
      status: 'open',
      ai_description: 'Saved via offline fallback — routed directly for review.',
    })
    .select(
      'id, image_url, gps_accuracy, category, type, severity, ai_description, cluster_count, priority, department, status, created_at, assigned_at, resolved_at',
    )
    .single();

  if (insertError || !inserted) {
    throw new Error(insertError?.message ?? 'Failed to save report.');
  }

  return {
    report: {
      id: inserted.id,
      image_url: inserted.image_url,
      lat: input.lat,
      lng: input.lng,
      gps_accuracy: inserted.gps_accuracy,
      category: categoryMeta.id,
      type: inserted.type,
      severity: inserted.severity,
      ai_description: inserted.ai_description,
      ai_status: 'failed',
      cluster_count: inserted.cluster_count,
      priority: inserted.priority,
      department: (inserted.department as Report['department']) ?? null,
      status: inserted.status,
      created_at: inserted.created_at,
      assigned_at: inserted.assigned_at,
      resolved_at: inserted.resolved_at,
    },
    source: 'direct-insert',
  };
}

export async function submitReport(
  input: SubmitReportInput,
): Promise<SubmitReportResult> {
  return saveReportAsync(input);
}
