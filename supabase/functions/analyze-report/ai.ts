import {
  ALLOWED_CATEGORIES,
  type AnalysisResult,
  type CanonicalCategory,
  type ExtentSize,
  type LanesBlocked,
  type ReportType,
  normalizeCategory,
} from './mock.ts';

const GEMINI_TIMEOUT_MS = 8_000;
const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';

const PROMPT = `You assess a citizen's street photo from an Indian city. Be conservative: if unsure, say so.
Return JSON only:
- category: tree|accident|construction|event|drainage|waste|damage
- type: blockage|cleanliness
- lanes_blocked: none|partial|full|unknown (only "full" if the whole carriageway is clearly obstructed)
- extent: small|medium|large (share of the road or area affected, no metres)
- severity: 1-5
- confidence: 0-1 (how sure you are that this is a real, current outdoor road problem; < 0.45 if indoor, person portrait, laptop, or not on a road)
- is_real_scene: false for indoor rooms, laptops, screens, screenshots, stock or AI-generated images, or non-road scenes
- contains_person: true if ANY human, face, or person appears anywhere in the photo
- person_is_main_subject: true if the photo is a selfie, portrait, people indoors, or focuses on a person rather than an outdoor street hazard
- likely_temporary: true if it looks short-lived (crowd, stopped vehicle, procession)
- needs_confirmation: true if confidence < 0.7 or the road relationship is unclear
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
  lanes_blocked?: unknown;
  extent?: unknown;
  severity?: unknown;
  confidence?: unknown;
  is_real_scene?: unknown;
  is_real?: unknown;
  contains_person?: unknown;
  person_is_main_subject?: unknown;
  likely_temporary?: unknown;
  needs_confirmation?: unknown;
  road_blocked?: unknown;
  description?: unknown;
  ai_description?: unknown;
}

const VALID_LANES: readonly LanesBlocked[] = ['none', 'partial', 'full', 'unknown'];
const VALID_EXTENTS: readonly ExtentSize[] = ['small', 'medium', 'large'];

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

function validateGeminiJson(
  raw: RawGeminiJson,
  userLanesBlocked?: LanesBlocked,
): AnalysisResult {
  const canonical = normalizeCategory(raw.category);
  if (!canonical) {
    throw new Error('Invalid category returned by Gemini');
  }

  const validType: ReportType =
    raw.type === 'cleanliness' ? 'cleanliness' : 'blockage';

  const lanes_blocked: LanesBlocked = VALID_LANES.includes(
    raw.lanes_blocked as LanesBlocked,
  )
    ? (raw.lanes_blocked as LanesBlocked)
    : 'unknown';

  const extent: ExtentSize = VALID_EXTENTS.includes(raw.extent as ExtentSize)
    ? (raw.extent as ExtentSize)
    : 'medium';

  const sev = Number(raw.severity);
  const clampedSeverity = (
    Number.isFinite(sev) ? Math.min(5, Math.max(1, Math.round(sev))) : 3
  ) as 1 | 2 | 3 | 4 | 5;

  const rawConf = Number(raw.confidence ?? 0.65);
  let confidence = Number.isFinite(rawConf)
    ? Math.min(1, Math.max(0, rawConf))
    : 0.65;

  let needs_confirmation = Boolean(raw.needs_confirmation ?? confidence < 0.7);

  if (
    userLanesBlocked &&
    userLanesBlocked !== 'unknown' &&
    lanes_blocked !== 'unknown' &&
    userLanesBlocked !== lanes_blocked
  ) {
    confidence = Math.max(0, Number((confidence - 0.2).toFixed(2)));
    needs_confirmation = true;
  }

  const isRealScene =
    typeof raw.is_real_scene === 'boolean'
      ? raw.is_real_scene
      : typeof raw.is_real === 'boolean'
        ? raw.is_real
        : true;

  const likely_temporary = Boolean(
    raw.likely_temporary ?? (canonical === 'event' || canonical === 'accident'),
  );

  const rawDescription =
    typeof raw.description === 'string'
      ? raw.description
      : typeof raw.ai_description === 'string'
        ? raw.ai_description
        : '';

  const text = rawDescription.trim() || 'Street hazard detected.';
  const indoorOrPersonText = /\b(indoors|indoor|laptop|selfie|portrait|not related to any road)\b/i.test(
    text,
  );
  const mentionsPersonText = /\b(person|people|human|face|selfie|portrait)\b/i.test(text);

  const person_is_main_subject = Boolean(raw.person_is_main_subject) || indoorOrPersonText;
  const contains_person =
    Boolean(raw.contains_person) || person_is_main_subject || mentionsPersonText;
  const finalRealScene = isRealScene && !person_is_main_subject && !indoorOrPersonText;

  return {
    category: canonical as CanonicalCategory,
    type: validType,
    lanes_blocked,
    extent,
    severity: clampedSeverity,
    confidence,
    is_real_scene: finalRealScene,
    contains_person,
    person_is_main_subject,
    likely_temporary,
    needs_confirmation,
    road_blocked:
      typeof raw.road_blocked === 'boolean'
        ? raw.road_blocked
        : lanes_blocked === 'full' || lanes_blocked === 'partial',
    description: text,
    ai_source: 'gemini',
  };
}

export async function analyzeWithGemini(
  imageUrl?: string,
  inlineBase64?: string,
  hintCategory?: string,
  fallbackMimeType = 'image/jpeg',
  userLanesBlocked?: LanesBlocked,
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
                  (hintCategory ? `\nUser hint category: ${hintCategory}` : '') +
                  (userLanesBlocked
                    ? `\nUser road-blocked answer: ${userLanesBlocked}`
                    : ''),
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
              lanes_blocked: {
                type: 'STRING',
                enum: ['none', 'partial', 'full', 'unknown'],
              },
              extent: { type: 'STRING', enum: ['small', 'medium', 'large'] },
              severity: { type: 'INTEGER' },
              confidence: { type: 'NUMBER' },
              is_real_scene: { type: 'BOOLEAN' },
              contains_person: { type: 'BOOLEAN' },
              person_is_main_subject: { type: 'BOOLEAN' },
              likely_temporary: { type: 'BOOLEAN' },
              needs_confirmation: { type: 'BOOLEAN' },
              description: { type: 'STRING' },
            },
            required: [
              'category',
              'type',
              'lanes_blocked',
              'extent',
              'severity',
              'confidence',
              'is_real_scene',
              'contains_person',
              'person_is_main_subject',
              'likely_temporary',
              'needs_confirmation',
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
    return validateGeminiJson(parsed, userLanesBlocked);
  } finally {
    clearTimeout(timeoutId);
  }
}
