import {
  ALLOWED_CATEGORIES,
  type AnalysisResult,
  type CanonicalCategory,
  type ReportType,
  normalizeCategory,
} from './mock.ts';

const GEMINI_TIMEOUT_MS = 8_000;
const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';

const PROMPT = `You analyse a street photo reported by a citizen in an Indian city.
Return JSON only:
- category: tree | accident | construction | event | drainage | waste | damage
- type: blockage | cleanliness
- severity: 1-5 (5 = road fully blocked or people at risk)
- is_real_scene: false if this is a photo of a screen, a screenshot, a stock or AI-generated image, or has no street scene
- road_blocked: true | false
- description: one short sentence`;

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
}

interface RawGeminiJson {
  category?: unknown;
  type?: unknown;
  severity?: unknown;
  is_real_scene?: unknown;
  is_real?: unknown;
  road_blocked?: unknown;
  description?: unknown;
  ai_description?: unknown;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export async function resolveImageBase64(
  inlineBase64: string | undefined,
  imageUrl: string | undefined,
  fallbackMimeType = 'image/jpeg',
  signal?: AbortSignal,
): Promise<{ base64: string; mimeType: string }> {
  if (inlineBase64 && inlineBase64.trim().length > 0) {
    const match = inlineBase64.match(/^data:(image\/[\w.+-]+);base64,/i);
    return {
      base64: inlineBase64.replace(/^data:image\/[\w.+-]+;base64,/i, ''),
      mimeType: match?.[1] ?? fallbackMimeType,
    };
  }

  if (imageUrl && imageUrl.startsWith('http')) {
    const res = await fetch(imageUrl, { signal });
    if (!res.ok) {
      throw new Error(`Could not fetch image_url (${res.status})`);
    }
    const contentType =
      res.headers.get('content-type')?.split(';')[0] ?? fallbackMimeType;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { base64: bytesToBase64(bytes), mimeType: contentType };
  }

  throw new Error('No image_base64 or valid HTTP image_url supplied');
}

function validateGeminiJson(raw: RawGeminiJson): AnalysisResult {
  const canonical = normalizeCategory(raw.category);
  if (!canonical) {
    throw new Error('Invalid category returned by Gemini');
  }

  const validType: ReportType =
    raw.type === 'cleanliness' ? 'cleanliness' : 'blockage';

  const sev = Number(raw.severity);
  const clampedSeverity = (
    Number.isFinite(sev) ? Math.min(5, Math.max(1, Math.round(sev))) : 3
  ) as 1 | 2 | 3 | 4 | 5;

  const isRealScene =
    typeof raw.is_real_scene === 'boolean'
      ? raw.is_real_scene
      : typeof raw.is_real === 'boolean'
        ? raw.is_real
        : true;

  const rawDescription =
    typeof raw.description === 'string'
      ? raw.description
      : typeof raw.ai_description === 'string'
        ? raw.ai_description
        : '';

  return {
    category: canonical as CanonicalCategory,
    type: validType,
    severity: clampedSeverity,
    is_real_scene: isRealScene,
    road_blocked:
      typeof raw.road_blocked === 'boolean'
        ? raw.road_blocked
        : validType === 'blockage',
    description: rawDescription.trim() || 'Street hazard detected.',
    ai_source: 'gemini',
  };
}

export async function analyzeWithGemini(
  imageUrl?: string,
  inlineBase64?: string,
  hintCategory?: string,
  fallbackMimeType = 'image/jpeg',
): Promise<AnalysisResult> {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not configured');
  }

  const model =
    Deno.env.get('AI_MODEL') ||
    Deno.env.get('GEMINI_MODEL') ||
    DEFAULT_AI_MODEL;

  const ctrl = new AbortController();
  const timeoutId = setTimeout(() => ctrl.abort(), GEMINI_TIMEOUT_MS);

  try {
    const { base64, mimeType } = await resolveImageBase64(
      inlineBase64,
      imageUrl,
      fallbackMimeType,
      ctrl.signal,
    );

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const res = await fetch(endpoint, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text:
                  PROMPT +
                  (hintCategory ? `\nUser hint category: ${hintCategory}` : ''),
              },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              category: { type: 'STRING', enum: [...ALLOWED_CATEGORIES] },
              type: { type: 'STRING', enum: ['blockage', 'cleanliness'] },
              severity: { type: 'INTEGER' },
              is_real_scene: { type: 'BOOLEAN' },
              road_blocked: { type: 'BOOLEAN' },
              description: { type: 'STRING' },
            },
            required: [
              'category',
              'type',
              'severity',
              'is_real_scene',
              'road_blocked',
              'description',
            ],
          },
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }

    const data = (await res.json()) as GeminiResponse;
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Gemini returned empty JSON candidate');
    }

    const parsed = JSON.parse(rawText) as RawGeminiJson;
    return validateGeminiJson(parsed);
  } finally {
    clearTimeout(timeoutId);
  }
}
