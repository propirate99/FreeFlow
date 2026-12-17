import { supabase } from "../../core/supabase";
import type { AIAnalysisResult } from "../../core/types";
import type { AIProvider } from "./index";

export class GeminiAIProvider implements AIProvider {
  async analyze(imageBase64: string, mimeType = "image/jpeg"): Promise<AIAnalysisResult> {
    if (!supabase) {
      throw new Error("Supabase client is not configured.");
    }

    const { data, error } = await supabase.functions.invoke<AIAnalysisResult>(
      "analyze-report",
      {
        body: { imageBase64, mimeType },
      },
    );

    if (error || !data) {
      throw new Error(error?.message ?? "Empty AI response");
    }

    return data;
  }
}
