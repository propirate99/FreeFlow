import webpush from 'npm:web-push@3.6.7';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient } from '../_shared/supabase.ts';

interface NotifyPayload {
  report_id?: string;
  lat: number;
  lng: number;
  category: string;
  severity: number;
  description?: string;
  alert_radius_m?: number;
  radiusM?: number;
}

interface LatLng {
  lat: number;
  lng: number;
}

function pointToSegmentMeters(p: LatLng, a: LatLng, b: LatLng): number {
  const cosLat = Math.cos((p.lat * Math.PI) / 180);
  const mLat = 111_320;
  const mLng = 111_320 * cosLat;
  const px = (p.lng - a.lng) * mLng;
  const py = (p.lat - a.lat) * mLat;
  const vx = (b.lng - a.lng) * mLng;
  const vy = (b.lat - a.lat) * mLat;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px, py);
  const t = Math.max(0, Math.min(1, (px * vx + py * vy) / lenSq));
  return Math.hypot(px - t * vx, py - t * vy);
}

function isNearPolyline(point: LatLng, poly: LatLng[], maxMeters = 100): boolean {
  for (let i = 0; i < poly.length - 1; i += 1) {
    if (pointToSegmentMeters(point, poly[i], poly[i + 1]) <= maxMeters) {
      return true;
    }
  }
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as NotifyPayload;
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:team@freeflow.city';

    if (!vapidPublic || !vapidPrivate) {
      return new Response(
        JSON.stringify({ skipped: true, reason: 'VAPID keys not configured' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const supabase = createServiceClient();
    const radiusM = body.alert_radius_m ?? body.radiusM ?? (body.severity >= 4 ? 1500 : 1000);
    const point: LatLng = { lat: body.lat, lng: body.lng };

    // 1. Check active route watches within 100m corridor
    const { data: watches } = await supabase
      .from('route_watches')
      .select('client_id, polyline')
      .gt('active_until', new Date().toISOString());

    const matchedWatchClientIds = new Set<string>();
    const watchPolyByClient = new Map<string, LatLng[]>();

    for (const w of watches ?? []) {
      const poly = Array.isArray(w.polyline) ? (w.polyline as LatLng[]) : [];
      if (poly.length >= 2 && isNearPolyline(point, poly, 100)) {
        matchedWatchClientIds.add(w.client_id as string);
        watchPolyByClient.set(w.client_id as string, poly);
      }
    }

    // 2. Fetch push subscriptions and nearby users within alert radius
    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('client_id, subscription');

    const { data: nearbyUsers } = await supabase.rpc('users_near_point', {
      p_lat: body.lat,
      p_lng: body.lng,
      p_radius_m: radiusM,
    });
    const nearbyIds = new Set(
      ((nearbyUsers as Array<{ user_id: string }> | null) ?? []).map((u) => u.user_id),
    );

    let sent = 0;
    const staleClientIds: string[] = [];

    for (const row of subs ?? []) {
      const cid = row.client_id as string;
      const onWatchedRoute = matchedWatchClientIds.has(cid);
      if (!onWatchedRoute && !nearbyIds.has(cid) && nearbyIds.size > 0) {
        continue;
      }

      const poly = watchPolyByClient.get(cid);
      const dest = poly && poly.length > 0 ? poly[poly.length - 1] : point;
      const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${dest.lat.toFixed(
        5,
      )},${dest.lng.toFixed(5)}&travelmode=driving&dir_action=navigate`;
      const appleMapsUrl = `https://maps.apple.com/?daddr=${dest.lat.toFixed(
        5,
      )},${dest.lng.toFixed(5)}&dirflg=d`;

      const description =
        body.description ??
        `Severity ${body.severity}/5 reported within ${Math.round(radiusM)} m.`;

      const pushPayload = JSON.stringify({
        title: onWatchedRoute
          ? `🚨 Blockage on your watched route (${body.category})`
          : `⚠️ ${body.category} reported nearby`,
        body: `${description} • Tap for bypass route`,
        tag: `report-${body.report_id ?? Date.now()}`,
        urgent: body.severity >= 4 || onWatchedRoute,
        appUrl: `./?alertLat=${body.lat}&alertLng=${body.lng}`,
        googleMapsUrl,
        appleMapsUrl,
      });

      try {
        await webpush.sendNotification(
          row.subscription as webpush.PushSubscription,
          pushPayload,
        );
        sent += 1;
      } catch (pushErr) {
        const statusCode = (pushErr as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleClientIds.push(cid);
        }
      }
    }

    if (staleClientIds.length > 0) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .in('client_id', staleClientIds);
    }

    return jsonResponse({
      sent,
      notifiedCount: sent,
      watchedRouteHits: matchedWatchClientIds.size,
      message: `Dispatched ${sent} Web Push notification(s).`,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Push error' },
      500,
    );
  }
});
