import { FEATURE_FLAGS } from "@config/features";
import type { AIAnalysisResult } from "../../core/types";
import { GeminiAIProvider } from "./gemini";
import { MockAIProvider } from "./mock";

export interface AIProvider {
  analyze(imageBase64: string, mimeType?: string): Promise<AIAnalysisResult>;
}

const primary = new GeminiAIProvider();
const fallback = new MockAIProvider();

export async function analyzeReportImage(
  imageBase64: string,
  mimeType = "image/jpeg",
): Promise<AIAnalysisResult> {
  try {
    return await primary.analyze(imageBase64, mimeType);
  } catch {
    if (FEATURE_FLAGS.useMockAIOnError) {
      return fallback.analyze(imageBase64, mimeType);
    }
    throw new Error("AI analysis failed and fallback is disabled.");
  }
}

export { GeminiAIProvider, MockAIProvider };
