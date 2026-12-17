import { getCategoryMeta } from '../../config/categories';
import { addDemoReport } from '../../core/demoStore';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type {
  Report,
  SubmitReportInput,
  SubmitReportResult,
} from '../../core/types';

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

interface EdgeAnalyzeResponse extends Partial<Report> {
  report?: Partial<Report> & { id?: string };
  id?: string;
}

export async function submitReport(
  input: SubmitReportInput,
): Promise<SubmitReportResult> {
  const categoryMeta = getCategoryMeta(input.category);

  // Local Demo Mode when Supabase env vars are omitted
  if (!isSupabaseConfigured || !supabase) {
    const demoReport: Report = {
      id: `rep-${Date.now().toString(36)}`,
      image_url: input.image_url,
      image_hash: input.image_hash ?? null,
      client_id: input.client_id ?? null,
      lat: input.lat,
      lng: input.lng,
      gps_accuracy: input.accuracy,
      category: input.category,
      type: categoryMeta.type,
      severity: 3,
      ai_description: `Live citizen capture (${categoryMeta.label}) — queued for AI enrichment.`,
      cluster_count: 1,
      priority: 72,
      department: null,
      status: 'open',
      created_at: new Date().toISOString(),
      assigned_at: null,
      resolved_at: null,
    };
    addDemoReport(demoReport);
    return { report: demoReport, source: 'demo' };
  }

  // 1. Try Member B's hardened Edge Function 'analyze-report'
  try {
    const { data, error } = await supabase.functions.invoke<EdgeAnalyzeResponse>(
      'analyze-report',
      {
        body: {
          image_url: input.image_url,
          image_base64: input.image_base64,
          lat: input.lat,
          lng: input.lng,
          accuracy: input.accuracy,
          category: input.category,
          image_hash: input.image_hash,
          client_id: input.client_id,
        },
      },
    );

    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      if (status === 409) {
        throw new Error('This exact photo has already been submitted. Please take a new live photo.');
      }
      if (status === 429) {
        throw new Error('You have sent 5 reports in the last 10 minutes. Please wait briefly before reporting again.');
      }
      if (status === 400) {
        throw new Error('GPS signal accuracy must be within 100 m. Move outdoors and retry.');
      }
      if (status === 422) {
        throw new Error('Photo could not be verified as a live street hazard. Please retake clearly.');
      }
    }

    if (!error && data) {
      const returned = data.report ?? data;
      const report: Report = {
        id: returned.id ?? `fn-${Date.now()}`,
        image_url: input.image_url,
        image_hash: input.image_hash ?? returned.image_hash ?? null,
        client_id: input.client_id ?? returned.client_id ?? null,
        lat: input.lat,
        lng: input.lng,
        gps_accuracy: input.accuracy,
        category: input.category,
        type: categoryMeta.type,
        severity: returned.severity ?? 3,
        ai_description: returned.ai_description ?? null,
        road_blocked: returned.road_blocked ?? categoryMeta.type === 'blockage',
        ai_source: returned.ai_source ?? data.ai_source ?? undefined,
        sla_deadline: returned.sla_deadline ?? null,
        cluster_count: returned.cluster_count ?? 1,
        priority: returned.priority ?? 50,
        department: returned.department ?? null,
        status: returned.status ?? 'open',
        created_at: returned.created_at ?? new Date().toISOString(),
        assigned_at: returned.assigned_at ?? null,
        resolved_at: returned.resolved_at ?? null,
      };
      return { report, source: 'edge-function' };
    }
  } catch (err) {
    // Re-throw explicit hardening rejections (409 / 429 / 400 / 422) instead of falling back
    if (
      err instanceof Error &&
      (err.message.includes('already been submitted') ||
        err.message.includes('5 reports') ||
        err.message.includes('100 m') ||
        err.message.includes('could not be verified'))
    ) {
      throw err;
    }
    // Network / 5xx unavailability falls through to direct insert so no citizen report is lost
  }

  // 2. Guaranteed Fallback: Direct insert into 'reports'
  const { data: inserted, error: insertError } = await supabase
    .from('reports')
    .insert({
      image_url: input.image_url,
      image_hash: input.image_hash ?? null,
      client_id: input.client_id ?? null,
      geom: `SRID=4326;POINT(${input.lng} ${input.lat})`,
      gps_accuracy: input.accuracy,
      category: input.category,
      type: categoryMeta.type,
      severity: 3,
      department: categoryMeta.department,
      status: 'open',
    })
    .select(
      'id, image_url, gps_accuracy, category, type, severity, ai_description, cluster_count, priority, department, status, created_at, assigned_at, resolved_at',
    )
    .single();

  if (insertError || !inserted) {
    throw new Error(insertError?.message ?? 'Failed to save report.');
  }

  const fallbackReport: Report = {
    id: inserted.id,
    image_url: inserted.image_url,
    lat: input.lat,
    lng: input.lng,
    gps_accuracy: inserted.gps_accuracy,
    category: categoryMeta.id,
    type: inserted.type,
    severity: inserted.severity,
    ai_description: inserted.ai_description,
    cluster_count: inserted.cluster_count,
    priority: inserted.priority,
    department: (inserted.department as Report['department']) ?? null,
    status: inserted.status,
    created_at: inserted.created_at,
    assigned_at: inserted.assigned_at,
    resolved_at: inserted.resolved_at,
  };

  return { report: fallbackReport, source: 'direct-insert' };
}
