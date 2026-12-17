import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import type { AIAnalysisResult, ReportCategory } from "../_shared/types.ts";
import {
  type CanonicalCategory,
  type MockAnalysisResult,
  getMockAnalysis,
  normalizeCategory,
} from "./mock.ts";

const PROMPT = `Analyze this civic street photo and return ONLY valid JSON matching:
{
  "category": "tree" | "accident" | "construction" | "event" | "drainage" | "waste" | "damage",
  "type": "blockage" | "cleanliness",
  "severity": 1..5,
  "is_real_scene": boolean,
  "description": string
}
Set is_real_scene=false if this is a photo of a screen, monitor, stock photo, or AI-generated image.`;

const GEMINI_TIMEOUT_MS = 8_000;
const DEFAULT_GEMINI_MODEL = "gemini-2.0-flash";
const RATE_LIMIT_MAX_PER_10_MIN = 5;

const CANONICAL_TO_LEGACY_CATEGORY: Record<CanonicalCategory, ReportCategory> = {
  tree: "fallen_tree",
  accident: "accident",
  construction: "construction",
  event: "festival",
  drainage: "drainage",
  waste: "waste",
  damage: "property_damage",
};

const DEPARTMENT_MAP: Record<CanonicalCategory, string> = {
  drainage: "Sanitation",
  waste: "Sanitation",
  tree: "Parks",
  accident: "Traffic Police",
  construction: "Public Works",
  event: "Police",
  damage: "Civic Maintenance",
};

function departmentForCategory(cat: string): string {
  const canonical = normalizeCategory(cat);
  if (canonical) return DEPARTMENT_MAP[canonical];
  return "Civic Maintenance";
}

function toBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(""));
}

function validateAiJson(raw: unknown): MockAnalysisResult | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const canonical = normalizeCategory(obj.category);
  if (!canonical) return null;
  if (obj.type !== "blockage" && obj.type !== "cleanliness") return null;

  const sev = Number(obj.severity);
  if (!Number.isInteger(sev) || sev < 1 || sev > 5) return null;

  const isReal =
    typeof obj.is_real_scene === "boolean"
      ? obj.is_real_scene
      : typeof obj.is_real === "boolean"
        ? obj.is_real
        : null;
  if (isReal === null) return null;

  const rawDesc =
    typeof obj.description === "string"
      ? obj.description
      : typeof obj.ai_description === "string"
        ? obj.ai_description
        : "";
  if (!rawDesc.trim()) return null;

  return {
    category: canonical,
    type: obj.type,
    severity: sev as 1 | 2 | 3 | 4 | 5,
    is_real_scene: isReal,
    description: rawDesc.trim(),
  };
}

async function analyzeWithGemini(
  imageUrl?: string,
  imageBase64?: string,
  fallbackMimeType = "image/jpeg",
): Promise<MockAnalysisResult> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    let inlineBase64 = imageBase64;
    let mimeType = fallbackMimeType;

    if (!inlineBase64 && imageUrl && imageUrl.startsWith("http")) {
      const imgRes = await fetch(imageUrl, { signal: controller.signal });
      if (!imgRes.ok) {
        throw new Error(`Failed to fetch image (${imgRes.status})`);
      }
      mimeType = imgRes.headers.get("content-type")?.split(";")[0] || fallbackMimeType;
      const buf = new Uint8Array(await imgRes.arrayBuffer());
      inlineBase64 = toBase64(buf);
    }

    if (!inlineBase64) {
      throw new Error("No image payload available for Gemini analysis");
    }

    const model = Deno.env.get("GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL;
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: PROMPT },
              { inline_data: { mime_type: mimeType, data: inlineBase64 } },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini HTTP error ${res.status}`);
    }

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error("Empty Gemini response");
    }

    const parsed = JSON.parse(rawText) as unknown;
    const validated = validateAiJson(parsed);
    if (!validated) {
      throw new Error("Gemini JSON failed validation");
    }
    return validated;
  } finally {
    clearTimeout(timeoutId);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body: {
    imageBase64?: string;
    image_url?: string;
    lat?: number;
    lng?: number;
    accuracy?: number;
    category?: string;
    image_hash?: string;
    client_id?: string;
    mock_fake?: boolean;
    mimeType?: string;
  };

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body" }, 400);
  }

  const {
    imageBase64,
    image_url,
    lat,
    lng,
    accuracy,
    category,
    image_hash,
    client_id,
    mock_fake,
    mimeType = "image/jpeg",
  } = body;

  // Hardening Rule 1: Reject weak GPS (> 100 m) when accuracy is supplied
  if (typeof accuracy === "number" && (!Number.isFinite(accuracy) || accuracy > 100)) {
    return jsonResponse(
      { error: `GPS accuracy too low (${Math.round(accuracy)}m). Must be <= 100m.` },
      400,
    );
  }

  const isReportInsert =
    typeof image_url === "string" &&
    image_url.trim().length > 0 &&
    typeof lat === "number" &&
    typeof lng === "number";

  let supabase: ReturnType<typeof createServiceClient> | null = null;

  if (isReportInsert) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return jsonResponse({ error: "Invalid coordinates" }, 400);
    }

    supabase = createServiceClient();

    // Hardening Rule 2: Reject duplicate photo SHA-256 hash when present
    if (typeof image_hash === "string" && image_hash.trim().length > 0) {
      const { data: dupRow } = await supabase
        .from("reports")
        .select("id")
        .eq("image_hash", image_hash)
        .maybeSingle();

      if (dupRow) {
        return jsonResponse(
          { error: "Duplicate photo detected — this exact image was already reported." },
          409,
        );
      }
    }

    // Hardening Rule 3: Rate limit to 5 reports per 10 minutes per client_id when present
    if (typeof client_id === "string" && client_id.trim().length > 0) {
      const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
      const { count: recentCount } = await supabase
        .from("reports")
        .select("id", { count: "exact", head: true })
        .eq("client_id", client_id)
        .gte("created_at", tenMinsAgo);

      if ((recentCount ?? 0) >= RATE_LIMIT_MAX_PER_10_MIN) {
        return jsonResponse(
          { error: "Rate limit reached: max 5 reports every 10 minutes." },
          429,
        );
      }
    }
  }

  const mockFlag = Deno.env.get("MOCK_AI") === "true";
  let result: MockAnalysisResult;
  let aiSource: "gemini" | "mock" = "gemini";

  if (mock_fake === true) {
    const fallback = getMockAnalysis(category);
    result = {
      ...fallback,
      severity: 1,
      is_real_scene: false,
      description:
        "Rejected: scene does not depict a real roadway obstruction or cleanliness hazard.",
    };
    aiSource = "mock";
  } else if (mockFlag) {
    result = getMockAnalysis(category);
    aiSource = "mock";
  } else {
    try {
      result = await analyzeWithGemini(image_url, imageBase64, mimeType);
    } catch (err) {
      console.warn("Gemini analysis failed or timed out, falling back to mock:", err);
      result = getMockAnalysis(category);
      aiSource = "mock";
    }
  }

  const legacyResult: AIAnalysisResult = {
    category: CANONICAL_TO_LEGACY_CATEGORY[result.category],
    type: result.type,
    severity: result.severity,
    is_real: result.is_real_scene,
    ai_description: result.description,
    source: aiSource === "gemini" ? "gemini" : "fallback",
  };

  if (isReportInsert && supabase && typeof lat === "number" && typeof lng === "number") {
    const finalCanonicalCategory = normalizeCategory(category) ?? result.category;
    const dept = departmentForCategory(finalCanonicalCategory);

    // Hardening Rule 4: Store rejected row and return 422 if AI flags non-real scene
    if (!result.is_real_scene) {
      await supabase.from("reports").insert({
        image_url,
        geom: `SRID=4326;POINT(${lng} ${lat})`,
        gps_accuracy: typeof accuracy === "number" ? accuracy : 20,
        category: finalCanonicalCategory,
        type: result.type,
        severity: 1,
        is_real: false,
        ai_description: result.description,
        department: dept,
        ai_source: aiSource,
        status: "rejected",
        image_hash: image_hash ?? null,
        client_id: client_id ?? null,
      });

      return jsonResponse(
        { error: "AI verification failed: photo does not appear to be a real street scene." },
        422,
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from("reports")
      .insert({
        image_url,
        geom: `SRID=4326;POINT(${lng} ${lat})`,
        gps_accuracy: typeof accuracy === "number" ? accuracy : 20,
        category: finalCanonicalCategory,
        type: result.type,
        severity: result.severity,
        is_real: true,
        ai_description: result.description,
        department: dept,
        ai_source: aiSource,
        status: "open",
        image_hash: image_hash ?? null,
        client_id: client_id ?? null,
      })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return jsonResponse({ error: "Duplicate photo hash rejected." }, 409);
      }
      return jsonResponse({ error: insertError.message }, 500);
    }

    return jsonResponse(
      {
        ...inserted,
        report: { ...inserted, lat, lng },
        ...legacyResult,
        ai_source: aiSource,
      },
      201,
    );
  }

  return jsonResponse({
    ...legacyResult,
    ai_source: aiSource,
    canonical_category: result.category,
  });
});
