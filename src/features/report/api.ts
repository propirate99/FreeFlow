import { getDepartmentForCategory } from "@config/categories";
import { PRIORITY_CONFIG, computePriorityScore } from "@config/priority";
import { eventBus } from "@core/eventBus";
import { supabase } from "@core/supabase";
import type { CivicReport, LatLng } from "@core/types";
import { analyzeReportImage } from "@services/ai";

export interface SubmitReportPayload {
  imageBase64: string;
  location: LatLng;
  gpsAccuracy: number;
  userId?: string | null;
}

async function hashBase64(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(input.slice(0, 4096));
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `hash-${input.length}`;
}

export async function submitCivicReport(payload: SubmitReportPayload): Promise<CivicReport> {
  if (payload.gpsAccuracy > PRIORITY_CONFIG.maxGpsAccuracyMeters) {
    throw new Error(
      `GPS accuracy (${Math.round(payload.gpsAccuracy)}m) exceeds ${PRIORITY_CONFIG.maxGpsAccuracyMeters}m limit.`,
    );
  }

  const [analysis, imageHash] = await Promise.all([
    analyzeReportImage(payload.imageBase64),
    hashBase64(payload.imageBase64),
  ]);

  const department = getDepartmentForCategory(analysis.category);
  const priority = computePriorityScore({
    severity: analysis.severity,
    clusterCount: 1,
  });

  const draft: CivicReport = {
    id: crypto.randomUUID(),
    user_id: payload.userId ?? null,
    image_url: `data:image/jpeg;base64,${payload.imageBase64}`,
    image_hash: imageHash,
    lat: payload.location.lat,
    lng: payload.location.lng,
    gps_accuracy: payload.gpsAccuracy,
    category: analysis.category,
    type: analysis.type,
    severity: analysis.severity,
    is_real: analysis.is_real,
    ai_description: analysis.ai_description,
    priority,
    department,
    status: analysis.is_real ? "open" : "rejected",
    created_at: new Date().toISOString(),
  };

  if (supabase && analysis.is_real) {
    await supabase.from("reports").insert({
      id: draft.id,
      user_id: draft.user_id,
      image_url: draft.image_url,
      image_hash: draft.image_hash,
      geom: `POINT(${draft.lng} ${draft.lat})`,
      gps_accuracy: draft.gps_accuracy,
      category: draft.category,
      type: draft.type,
      severity: draft.severity,
      is_real: draft.is_real,
      ai_description: draft.ai_description,
      priority: draft.priority,
      department: draft.department,
      status: draft.status,
    });
  }

  eventBus.emit("report:submitted", draft);
  return draft;
}
