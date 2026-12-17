export type ReportCategory =
  | "drainage"
  | "waste"
  | "fallen_tree"
  | "accident"
  | "construction"
  | "festival"
  | "property_damage";

export type ReportType = "blockage" | "cleanliness";

export interface AIAnalysisResult {
  category: ReportCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  is_real: boolean;
  ai_description: string;
  source: "gemini" | "fallback";
}
