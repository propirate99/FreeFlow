import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { imageBase64, mimeType = "image/jpeg" } = await req.json();
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";

    if (!apiKey || !imageBase64) {
      return jsonResponse(FALLBACK_RESULT);
    }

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
              { inline_data: { mime_type: mimeType, data: imageBase64 } },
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
      return jsonResponse(FALLBACK_RESULT);
    }

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return jsonResponse(FALLBACK_RESULT);
    }

    const parsed = JSON.parse(rawText) as Omit<AIAnalysisResult, "source">;
    return jsonResponse({ ...parsed, source: "gemini" });
  } catch {
    return jsonResponse(FALLBACK_RESULT);
  }
});
