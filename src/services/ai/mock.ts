import type { AIAnalysisResult } from "../../core/types";
import type { AIProvider } from "./index";

export class MockAIProvider implements AIProvider {
  async analyze(_imageBase64: string, _mimeType = "image/jpeg"): Promise<AIAnalysisResult> {
    return {
      category: "fallen_tree",
      type: "blockage",
      severity: 4,
      is_real: true,
      ai_description: "Demo fallback: Tree branches partially obstructing roadway.",
      source: "fallback",
    };
  }
}
