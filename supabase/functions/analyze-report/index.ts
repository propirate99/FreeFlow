import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient } from '../_shared/supabase.ts';
import type { AIAnalysisResult, ReportCategory } from '../_shared/types.ts';
import { analyzeWithGemini } from './ai.ts';
import {
  type AnalysisResult,
  type CanonicalCategory,
  CATEGORY_MAP,
  analyzeMock,
  normalizeCategory,
} from './mock.ts';

const RATE_LIMIT_MAX_PER_10_MIN = 5;

function extractStoragePath(imageUrl: string | undefined): string | null {
  if (!imageUrl) return null;
  const marker = '/storage/v1/object/public/report-images/';
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(imageUrl.slice(idx + marker.length).split('?')[0]);
}

const CANONICAL_TO_LEGACY_CATEGORY: Record<CanonicalCategory, ReportCategory> = {
  tree: 'fallen_tree',
  accident: 'accident',
  construction: 'construction',
  event: 'festival',
  drainage: 'drainage',
  waste: 'waste',
  damage: 'property_damage',
};

interface AnalyzeRequest {
  image_base64?: string;
  imageBase64?: string;
  image_url?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  category?: string;
  user_lanes_blocked?: 'none' | 'partial' | 'full' | 'unknown';
  image_hash?: string;
  client_id?: string;
  mock_fake?: boolean;
  mimeType?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let body: AnalyzeRequest;
  try {
    body = (await req.json()) as AnalyzeRequest;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  const {
    image_base64,
    imageBase64,
    image_url,
    lat,
    lng,
    accuracy,
    category,
    user_lanes_blocked,
    image_hash,
    client_id,
    mock_fake,
    mimeType = 'image/jpeg',
  } = body;

  const inlineImage = image_base64 ?? imageBase64;

  // Hardening Rule 1: Reject weak GPS (> 100 m) when accuracy is supplied
  if (typeof accuracy === 'number' && (!Number.isFinite(accuracy) || accuracy > 100)) {
    return jsonResponse(
      { error: `GPS accuracy too low (${Math.round(accuracy)}m). Must be <= 100m.` },
      400,
    );
  }

  const isReportInsert =
    typeof image_url === 'string' &&
    image_url.trim().length > 0 &&
    typeof lat === 'number' &&
    typeof lng === 'number';

  let supabase: ReturnType<typeof createServiceClient> | null = null;

  if (isReportInsert) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return jsonResponse({ error: 'Invalid coordinates' }, 400);
    }

    supabase = createServiceClient();

    // Hardening Rule 2: Reject duplicate photo SHA-256 hash when present
    if (typeof image_hash === 'string' && image_hash.trim().length > 0) {
      const { data: dupRow } = await supabase
        .from('reports')
        .select('id')
        .eq('image_hash', image_hash)
        .maybeSingle();

      if (dupRow) {
        return jsonResponse(
          { error: 'Duplicate photo detected — this exact image was already reported.' },
          409,
        );
      }
    }

    // Hardening Rule 3: Rate limit to 5 reports per 10 minutes per client_id when present
    if (typeof client_id === 'string' && client_id.trim().length > 0) {
      const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
      const { count: recentCount } = await supabase
        .from('reports')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', client_id)
        .gte('created_at', tenMinsAgo);

      if ((recentCount ?? 0) >= RATE_LIMIT_MAX_PER_10_MIN) {
        return jsonResponse(
          { error: 'Rate limit reached: max 5 reports every 10 minutes.' },
          429,
        );
      }
    }
  }

  const useMockOnly = Deno.env.get('MOCK_AI') === 'true' || mock_fake === true;
  let analysis: AnalysisResult;

  if (useMockOnly) {
    analysis = analyzeMock(category, mock_fake === true, user_lanes_blocked);
  } else {
    try {
      analysis = await analyzeWithGemini(
        image_url,
        inlineImage,
        category,
        mimeType,
        user_lanes_blocked,
      );
    } catch (err) {
      console.warn('Gemini failed or timed out, falling back to mock:', err);
      analysis = analyzeMock(category, false, user_lanes_blocked);
    }
  }

  const legacyResult: AIAnalysisResult = {
    category: CANONICAL_TO_LEGACY_CATEGORY[analysis.category],
    type: analysis.type,
    severity: analysis.severity,
    is_real: analysis.is_real_scene,
    ai_description: analysis.description,
    source: analysis.ai_source === 'gemini' ? 'gemini' : 'fallback',
  };

  if (isReportInsert && supabase && typeof lat === 'number' && typeof lng === 'number') {
    const finalCanonicalCategory = normalizeCategory(category) ?? analysis.category;
    const dept = CATEGORY_MAP[finalCanonicalCategory].department;

    // Hardening Rule 4: Reject indoor/human/low-confidence/fake photos and purge raw storage upload
    const shouldReject =
      !analysis.is_real_scene ||
      analysis.person_is_main_subject ||
      analysis.confidence < 0.45;

    if (shouldReject) {
      const storagePath = extractStoragePath(image_url);
      if (storagePath) {
        await supabase.storage.from('report-images').remove([storagePath]);
      }

      await supabase.from('reports').insert({
        image_url: null,
        geom: `SRID=4326;POINT(${lng} ${lat})`,
        gps_accuracy: typeof accuracy === 'number' ? accuracy : 20,
        category: finalCanonicalCategory,
        type: analysis.type,
        severity: 1,
        confidence: analysis.confidence,
        is_real: false,
        contains_person: analysis.contains_person || analysis.person_is_main_subject,
        person_is_main_subject: analysis.person_is_main_subject,
        ai_description: analysis.description,
        department: dept,
        ai_source: analysis.ai_source,
        ai_status: 'rejected',
        status: 'rejected',
        priority: 0,
        reward_points: 0,
        worker_payout_inr: 0,
        road_blocked: false,
        image_hash: image_hash ?? null,
        client_id: client_id ?? null,
      });

      return jsonResponse(
        {
          error: analysis.person_is_main_subject
            ? 'Privacy filter: please photograph the outdoor street hazard rather than people or indoor scenes.'
            : 'AI verification rejected: photo does not depict a real outdoor street hazard.',
        },
        422,
      );
    }

    const baseRow = {
      image_url,
      geom: `SRID=4326;POINT(${lng} ${lat})`,
      gps_accuracy: typeof accuracy === 'number' ? accuracy : 20,
      category: finalCanonicalCategory,
      type: analysis.type,
      severity: analysis.severity,
      is_real: true,
      contains_person: analysis.contains_person,
      person_is_main_subject: false,
      ai_description: analysis.description,
      department: dept,
      ai_source: analysis.ai_source,
      status: 'open',
      image_hash: image_hash ?? null,
      client_id: client_id ?? null,
    };

    let { data: inserted, error: insertError } = await supabase
      .from('reports')
      .insert({
        ...baseRow,
        confidence: analysis.confidence,
        lanes_blocked: analysis.lanes_blocked,
        extent: analysis.extent,
        likely_temporary: analysis.likely_temporary,
        needs_confirmation: analysis.needs_confirmation,
        verified: analysis.confidence >= 0.7 && !analysis.needs_confirmation,
        road_blocked: analysis.road_blocked,
        reward_points: 25,
        worker_payout_inr: 200 + analysis.severity * 150,
      })
      .select('*')
      .single();

    // Graceful retry if migration 010/012 columns have not been applied yet
    if (
      insertError &&
      (insertError.code === 'PGRST204' ||
        insertError.message?.includes('road_blocked') ||
        insertError.message?.includes('reward_points') ||
        insertError.message?.includes('worker_payout_inr'))
    ) {
      const retry = await supabase
        .from('reports')
        .insert(baseRow)
        .select('*')
        .single();
      inserted = retry.data;
      insertError = retry.error;
    }

    if (insertError) {
      if (insertError.code === '23505') {
        return jsonResponse({ error: 'Duplicate photo hash rejected.' }, 409);
      }
      return jsonResponse({ error: insertError.message }, 500);
    }

    // Trigger Web Push + route_watches fanout for verified street incidents
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (supabaseUrl && serviceRoleKey && inserted?.id) {
      const alertRadiusM = analysis.severity >= 4 ? 1500 : 1000;
      await fetch(`${supabaseUrl}/functions/v1/notify-nearby`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        body: JSON.stringify({
          report_id: inserted.id,
          lat,
          lng,
          category: finalCanonicalCategory,
          severity: analysis.severity,
          description: analysis.description,
          alert_radius_m: alertRadiusM,
        }),
      }).catch((pushErr) => {
        console.warn('notify-nearby web push invocation skipped:', pushErr);
      });
    }

    return jsonResponse(
      {
        ...inserted,
        report: { ...inserted, lat, lng },
        ...legacyResult,
        lanes_blocked: analysis.lanes_blocked,
        extent: analysis.extent,
        confidence: analysis.confidence,
        likely_temporary: analysis.likely_temporary,
        needs_confirmation: analysis.needs_confirmation,
        road_blocked: analysis.road_blocked,
        ai_source: analysis.ai_source,
      },
      201,
    );
  }

  return jsonResponse({
    ...legacyResult,
    lanes_blocked: analysis.lanes_blocked,
    extent: analysis.extent,
    confidence: analysis.confidence,
    likely_temporary: analysis.likely_temporary,
    needs_confirmation: analysis.needs_confirmation,
    road_blocked: analysis.road_blocked,
    ai_source: analysis.ai_source,
    canonical_category: analysis.category,
  });
});
