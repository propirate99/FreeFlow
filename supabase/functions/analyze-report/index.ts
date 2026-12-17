import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import type { AIAnalysisResult } from "../_shared/types.ts";

const FALLBACK_RESULT: AIAnalysisResult = {
  category: "waste",
  type: "cleanliness",
  severity: 3,
  is_real: true,
  ai_description: "Fallback analysis: roadside obstruction or waste accumulation detected.",
  source: "fallback",
};

const PROMPT = `Analyze this civic street photo and return ONLY valid JSON matching:
{
  "category": "drainage" | "waste" | "fallen_tree" | "accident" | "construction" | "festival" | "property_damage",
  "type": "blockage" | "cleanliness",
  "severity": 1..5,
  "is_real": boolean,
  "ai_description": string
}
Set is_real=false if this is a photo of a screen, monitor, stock image, or clearly fabricated.`;

function categoryToReportType(cat: string): "blockage" | "cleanliness" {
  return cat === "drainage" || cat === "waste" ? "cleanliness" : "blockage";
}

function departmentForCategory(cat: string): string {
  switch (cat) {
    case "tree":
    case "fallen_tree":
      return "Parks";
    case "accident":
      return "Traffic Police";
    case "construction":
    case "damage":
    case "property_damage":
      return "Public Works";
    case "event":
    case "festival":
      return "Police";
    case "drainage":
      return "Civic Maintenance";
    case "waste":
      return "Sanitation";
    default:
      return "Civic Maintenance";
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const {
      imageBase64,
      image_url,
      lat,
      lng,
      accuracy,
      category,
      mimeType = "image/jpeg",
    } = body as {
      imageBase64?: string;
      image_url?: string;
      lat?: number;
      lng?: number;
      accuracy?: number;
      category?: string;
      mimeType?: string;
    };

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";

    let inlineBase64 = imageBase64;
    if (!inlineBase64 && image_url && image_url.startsWith("http")) {
      try {
        const imgRes = await fetch(image_url);
        if (imgRes.ok) {
          const buf = new Uint8Array(await imgRes.arrayBuffer());
          let binary = "";
          for (let i = 0; i < buf.byteLength; i += 1) {
            binary += String.fromCharCode(buf[i]);
          }
          inlineBase64 = btoa(binary);
        }
      } catch {
        // Proceed to fallback if remote image fetch fails
      }
    }

    let analysis: AIAnalysisResult = FALLBACK_RESULT;
    if (apiKey && inlineBase64) {
      const endpoint =
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const res = await fetch(endpoint, {
        method: "POST",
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

      if (res.ok) {
        const payload = await res.json();
        const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = JSON.parse(rawText) as Omit<AIAnalysisResult, "source">;
          analysis = { ...parsed, source: "gemini" };
        }
      }
    }

    // If Task 1 client invoked with image_url + lat/lng, persist into public.reports and return { report }
    if (image_url && typeof lat === "number" && typeof lng === "number") {
      const finalCategory = category || analysis.category;
      const supabase = createServiceClient();
      const { data: inserted, error: insertError } = await supabase
        .from("reports")
        .insert({
          image_url,
          geom: `SRID=4326;POINT(${lng} ${lat})`,
          gps_accuracy: accuracy ?? 20,
          category: finalCategory,
          type: categoryToReportType(finalCategory),
          severity: analysis.severity,
          is_real: analysis.is_real,
          ai_description: analysis.ai_description,
          department: departmentForCategory(finalCategory),
          status: analysis.is_real ? "open" : "rejected",
        })
        .select("*")
        .single();

      if (!insertError && inserted) {
        return jsonResponse({ report: { ...inserted, lat, lng }, ...analysis });
      }
    }

    return jsonResponse(analysis);
  } catch {
    return jsonResponse(FALLBACK_RESULT);
  }
});
