import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient } from "../_shared/supabase.ts";

interface NotifyRequest {
  lat: number;
  lng: number;
  category: string;
  severity: number;
  roadBearingDeg?: number;
  radiusM?: number;
}

function angularDiff(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as NotifyRequest;
    const supabase = createServiceClient();

    const { data, error } = await supabase.rpc("find_nearby_users", {
      p_lat: body.lat,
      p_lng: body.lng,
      p_radius_m: body.radiusM ?? 1000,
    });

    if (error) {
      return jsonResponse({ error: error.message }, 400);
    }

    const recipients = (data ?? []).filter((row: { heading_deg: number | null }) => {
      if (body.roadBearingDeg == null || row.heading_deg == null) return true;
      return angularDiff(row.heading_deg, body.roadBearingDeg) <= 60;
    });

    return jsonResponse({
      notifiedCount: recipients.length,
      recipients,
      message: `Alert: ${body.category} (severity ${body.severity}) ahead within 1 km. Rerouting recommended.`,
    });
  } catch (err) {
    return jsonResponse({ error: String(err) }, 500);
  }
});
