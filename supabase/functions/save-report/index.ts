import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient } from '../_shared/supabase.ts';
import { analyzeWithGemini } from '../analyze-report/ai.ts';
import {
  type AnalysisResult,
  CATEGORY_MAP,
  type LanesBlocked,
  analyzeMock,
  normalizeCategory,
} from '../analyze-report/mock.ts';

declare const EdgeRuntime:
  | { waitUntil?: (promise: Promise<unknown>) => void }
  | undefined;

const RATE_LIMIT_MAX_PER_10_MIN = 5;

function extractStoragePath(imageUrl: string | undefined): string | null {
  if (!imageUrl) return null;
  const marker = '/storage/v1/object/public/report-images/';
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(imageUrl.slice(idx + marker.length).split('?')[0]);
}

interface SaveReportRequest {
  image_url?: string;
  image_base64?: string;
  imageBase64?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  category?: string | null;
  user_lanes_blocked?: LanesBlocked;
  image_hash?: string;
  client_id?: string;
  user_id?: string | null;
  mock_fake?: boolean;
  mimeType?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function processReportInBackground(params: {
  reportId: string;
  imageUrl: string;
  imageBase64?: string;
  mimeType?: string;
  lat: number;
  lng: number;
  hintCategory?: string | null;
  userLanesBlocked?: LanesBlocked;
  mockFake?: boolean;
}): Promise<void> {
  const supabase = createServiceClient();

  try {
    await supabase
      .from('reports')
      .update({ ai_status: 'processing' })
      .eq('id', params.reportId);

    const useMockOnly =
      Deno.env.get('MOCK_AI') === 'true' || params.mockFake === true;

    let analysis: AnalysisResult;
    if (useMockOnly) {
      analysis = analyzeMock(
        params.hintCategory ?? undefined,
        params.mockFake === true,
        params.userLanesBlocked,
      );
    } else {
      try {
        analysis = await analyzeWithGemini(
          params.imageUrl,
          params.imageBase64,
          params.hintCategory ?? undefined,
          params.mimeType ?? 'image/jpeg',
          params.userLanesBlocked,
        );
      } catch (err) {
        console.warn('Gemini vision failed or timed out, falling back to mock:', err);
        analysis = analyzeMock(
          params.hintCategory ?? undefined,
          false,
          params.userLanesBlocked,
        );
      }
    }

    const nowIso = new Date().toISOString();
    const shouldReject =
      !analysis.is_real_scene ||
      analysis.person_is_main_subject ||
      analysis.confidence < 0.45;

    if (shouldReject) {
      const storagePath = extractStoragePath(params.imageUrl);
      if (storagePath) {
        await supabase.storage.from('report-images').remove([storagePath]);
      }

      await supabase
        .from('reports')
        .update({
          ai_status: 'rejected',
          status: 'rejected',
          is_real: false,
          contains_person: analysis.contains_person || analysis.person_is_main_subject,
          person_is_main_subject: analysis.person_is_main_subject,
          image_url: null,
          confidence: analysis.confidence,
          lanes_blocked: 'none',
          extent: analysis.extent,
          likely_temporary: analysis.likely_temporary,
          needs_confirmation: true,
          severity: 1,
          priority: 0,
          reward_points: 0,
          worker_payout_inr: 0,
          ai_description: analysis.description,
          ai_source: analysis.ai_source,
          road_blocked: false,
          analyzed_at: nowIso,
        })
        .eq('id', params.reportId);
      return;
    }

    const department = CATEGORY_MAP[analysis.category].department;
    const alertRadiusM = analysis.severity >= 4 ? 1500 : 1000;
    const isHighTrust = analysis.confidence >= 0.7 && !analysis.needs_confirmation;

    const { error: updateErr } = await supabase
      .from('reports')
      .update({
        category: analysis.category,
        type: analysis.type,
        lanes_blocked: analysis.lanes_blocked,
        extent: analysis.extent,
        severity: analysis.severity,
        confidence: analysis.confidence,
        likely_temporary: analysis.likely_temporary,
        needs_confirmation: analysis.needs_confirmation,
        contains_person: analysis.contains_person,
        person_is_main_subject: false,
        verified: isHighTrust,
        last_confirmed_at: nowIso,
        ai_description: analysis.description,
        ai_source: analysis.ai_source,
        road_blocked: analysis.road_blocked,
        department,
        ai_status: 'completed',
        status: 'open',
        is_real: true,
        reward_points: 25,
        alert_radius_m: alertRadiusM,
        analyzed_at: nowIso,
        notified_at: nowIso,
      })
      .eq('id', params.reportId);

    if (updateErr) {
      throw updateErr;
    }

    // Fan out 1 km / 1.5 km locality notifications after AI completes
    const { data: nearbyUsers } = await supabase.rpc('users_near_point', {
      p_lat: params.lat,
      p_lng: params.lng,
      p_radius_m: alertRadiusM,
    });

    const title = `${analysis.category.toUpperCase()} reported nearby`;
    const body = `${analysis.description} (${department} notified)`;

    const notificationRows =
      Array.isArray(nearbyUsers) && nearbyUsers.length > 0
        ? (nearbyUsers as Array<{ user_id: string }>).map((u) => ({
            report_id: params.reportId,
            target_user_id: u.user_id,
            category: analysis.category,
            severity: analysis.severity,
            title,
            body,
            radius_m: alertRadiusM,
            geom: `SRID=4326;POINT(${params.lng} ${params.lat})`,
          }))
        : [
            {
              report_id: params.reportId,
              target_user_id: null,
              category: analysis.category,
              severity: analysis.severity,
              title,
              body,
              radius_m: alertRadiusM,
              geom: `SRID=4326;POINT(${params.lng} ${params.lat})`,
            },
          ];

    const { error: notifyErr } = await supabase
      .from('area_notifications')
      .insert(notificationRows);

    if (notifyErr) {
      console.warn('area_notifications insert skipped:', notifyErr.message);
    }

    // Trigger Web Push + route_watches fanout for drivers in Google/Apple Maps
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (supabaseUrl && serviceRoleKey) {
      await fetch(`${supabaseUrl}/functions/v1/notify-nearby`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        body: JSON.stringify({
          report_id: params.reportId,
          lat: params.lat,
          lng: params.lng,
          category: analysis.category,
          severity: analysis.severity,
          description: analysis.description,
          alert_radius_m: alertRadiusM,
        }),
      }).catch((pushErr) => {
        console.warn('notify-nearby web push invocation skipped:', pushErr);
      });
    }
  } catch (bgErr) {
    console.error('Background AI pipeline failed:', bgErr);
    await supabase
      .from('reports')
      .update({
        ai_status: 'failed',
        status: 'open',
        analyzed_at: new Date().toISOString(),
      })
      .eq('id', params.reportId);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const payload = (await req.json()) as SaveReportRequest;
    const {
      image_url,
      image_base64,
      imageBase64,
      lat,
      lng,
      accuracy,
      category,
      user_lanes_blocked,
      image_hash,
      client_id,
      mock_fake,
      mimeType = 'image/jpeg',
    } = payload;

    const inlineImage = image_base64 ?? imageBase64;

    if (
      !image_url ||
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      typeof accuracy !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(accuracy) ||
      !image_hash ||
      !client_id
    ) {
      return jsonResponse(
        {
          error:
            'Missing required fields (image_url, lat, lng, accuracy, image_hash, client_id).',
        },
        400,
      );
    }

    if (accuracy > 100) {
      return jsonResponse(
        { error: `GPS accuracy too poor (${Math.round(accuracy)}m). Must be <= 100m.` },
        400,
      );
    }

    const supabase = createServiceClient();

    // Resolve authenticated Supabase user from JWT if present (never spoofed by payload alone if JWT differs)
    let resolvedUserId: string | null = null;
    const authHeader = req.headers.get('Authorization') ?? '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token && token.split('.').length === 3) {
        const { data: authData } = await supabase.auth.getUser(token);
        if (authData.user?.id) {
          resolvedUserId = authData.user.id;
        }
      }
    }
    if (!resolvedUserId && typeof payload.user_id === 'string' && UUID_REGEX.test(payload.user_id)) {
      resolvedUserId = payload.user_id;
    }

    const { data: existingHash } = await supabase
      .from('reports')
      .select('id')
      .eq('image_hash', image_hash)
      .maybeSingle();

    if (existingHash) {
      return jsonResponse(
        { error: 'Duplicate photo already submitted. Please capture a fresh live photo.' },
        409,
      );
    }

    const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count: recentCount } = await supabase
      .from('reports')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', client_id)
      .gte('created_at', tenMinsAgo);

    if ((recentCount ?? 0) >= RATE_LIMIT_MAX_PER_10_MIN) {
      return jsonResponse(
        { error: 'Rate limit exceeded (max 5 reports per 10 minutes).' },
        429,
      );
    }

    const normalizedHint = normalizeCategory(category);
    const hintCat = normalizedHint ?? 'damage';
    const hintType = CATEGORY_MAP[hintCat].type;
    const initialLanes: LanesBlocked = user_lanes_blocked ?? 'unknown';

    const { data: savedRow, error: saveErr } = await supabase
      .from('reports')
      .insert({
        user_id: resolvedUserId,
        image_url,
        geom: `SRID=4326;POINT(${lng} ${lat})`,
        gps_accuracy: accuracy,
        category: hintCat,
        type: hintType,
        lanes_blocked: initialLanes,
        confidence: 0.5,
        needs_confirmation: true,
        user_hint_category: normalizedHint,
        ai_status: 'pending',
        status: 'pending_ai',
        is_real: true,
        severity: 3,
        ai_description: 'Captured — queued for background AI categorization.',
        image_hash,
        client_id,
      })
      .select('*')
      .single();

    if (saveErr || !savedRow) {
      if (saveErr?.code === '23505') {
        return jsonResponse({ error: 'Duplicate photo rejected.' }, 409);
      }
      throw saveErr ?? new Error('Failed to save report.');
    }

    const bgTask = processReportInBackground({
      reportId: savedRow.id,
      imageUrl: image_url,
      imageBase64: inlineImage,
      mimeType,
      lat,
      lng,
      hintCategory: normalizedHint ?? category ?? null,
      userLanesBlocked: initialLanes,
      mockFake: mock_fake,
    });

    if (typeof EdgeRuntime !== 'undefined' && typeof EdgeRuntime.waitUntil === 'function') {
      EdgeRuntime.waitUntil(bgTask);
    } else {
      void bgTask;
    }

    return jsonResponse(
      {
        report: savedRow,
        message: 'Photo saved. AI categorization & locality alerts queued in background.',
      },
      202,
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      500,
    );
  }
});
