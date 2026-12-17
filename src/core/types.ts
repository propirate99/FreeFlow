export type UserRole = "citizen" | "officer" | "shop";

export type ReportCategory =
  | "drainage"
  | "waste"
  | "fallen_tree"
  | "accident"
  | "construction"
  | "festival"
  | "property_damage";

export type ReportType = "blockage" | "cleanliness";

export type ReportStatus = "open" | "assigned" | "in_progress" | "resolved" | "rejected";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface UserProfile {
  id: string;
  role: UserRole;
  home_area?: string;
}

export interface CivicReport {
  id: string;
  user_id?: string | null;
  image_url: string;
  image_hash?: string | null;
  lat: number;
  lng: number;
  gps_accuracy: number;
  category: ReportCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  is_real: boolean;
  ai_description: string;
  cluster_id?: string | null;
  cluster_count?: number;
  priority: number;
  road_factor?: number;
  department: string;
  status: ReportStatus;
  created_at: string;
  assigned_at?: string | null;
  resolved_at?: string | null;
  resolution_image_url?: string | null;
}

export interface ShopOffer {
  id: string;
  name: string;
  lat: number;
  lng: number;
  offer: string;
  radius_m: number;
  active: boolean;
  distance_m?: number;
}

export interface AIAnalysisResult {
  category: ReportCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  is_real: boolean;
  ai_description: string;
  source: "gemini" | "fallback";
}

export interface RouteCandidate {
  id: string;
  coordinates: LatLng[];
  durationSec: number;
  distanceMeters: number;
  summary?: string;
}

export interface ScoredRoute extends RouteCandidate {
  blockagesHit: number;
  cleanlinessHit: number;
  penaltySec: number;
  totalCostSec: number;
  isRecommended: boolean;
  isCleanerRoute: boolean;
}
