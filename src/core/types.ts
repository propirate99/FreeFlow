export type UserRole = 'citizen' | 'officer' | 'shop';

export type ReportCategory =
  | 'drainage'
  | 'waste'
  | 'fallen_tree'
  | 'accident'
  | 'construction'
  | 'festival'
  | 'property_damage';

export type CategoryId =
  | 'tree'
  | 'accident'
  | 'construction'
  | 'event'
  | 'drainage'
  | 'waste'
  | 'damage';

export type Department =
  | 'Sanitation'
  | 'Parks'
  | 'Traffic Police'
  | 'Public Works'
  | 'Police'
  | 'Civic Maintenance';

export type ReportType = 'blockage' | 'cleanliness';

export type ReportStatus = 'open' | 'assigned' | 'in_progress' | 'resolved';

export type CivicReportStatus = ReportStatus | 'rejected';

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
  status: CivicReportStatus;
  created_at: string;
  assigned_at?: string | null;
  resolved_at?: string | null;
  resolution_image_url?: string | null;
}

export interface CategoryItem {
  id: CategoryId;
  label: string;
  emoji: string;
  color: string;
  type: ReportType;
  department: Department;
  weight: number;
}

export type Report = {
  id: string;
  image_url: string;
  lat: number;
  lng: number;
  gps_accuracy: number | null;
  category: CategoryId;
  type: ReportType;
  severity: number;
  ai_description: string | null;
  cluster_count: number;
  priority: number;
  department: Department | null;
  status: ReportStatus;
  created_at: string;
  assigned_at: string | null;
  resolved_at: string | null;
  sla_due_at?: string | null;
  cluster_id?: string | null;
  ai_source?: 'gemini' | 'mock' | string | null;
};

export type ReportRow = {
  id: string;
  user_id?: string | null;
  image_url: string;
  image_hash?: string | null;
  geom: string;
  gps_accuracy: number | null;
  category: string;
  type: ReportType;
  severity: number;
  is_real?: boolean;
  ai_description: string | null;
  cluster_id?: string | null;
  cluster_count: number;
  priority: number;
  road_factor?: number;
  department: string | null;
  status: ReportStatus;
  created_at: string;
  assigned_at: string | null;
  resolved_at: string | null;
  resolution_image_url?: string | null;
};

export type ReportInsert = {
  id?: string;
  user_id?: string | null;
  image_url: string;
  image_hash?: string | null;
  geom: string;
  gps_accuracy?: number | null;
  category: string;
  type: ReportType;
  severity?: number;
  is_real?: boolean;
  ai_description?: string | null;
  cluster_id?: string | null;
  cluster_count?: number;
  priority?: number;
  road_factor?: number;
  department?: string | null;
  status?: ReportStatus;
  created_at?: string;
  assigned_at?: string | null;
  resolved_at?: string | null;
};

export type ReportUpdate = {
  department?: string | null;
  status?: ReportStatus;
  assigned_at?: string | null;
  resolved_at?: string | null;
  severity?: number;
  priority?: number;
  ai_description?: string | null;
  resolution_image_url?: string | null;
};

export type ShopOffer = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  offer: string;
  radius_m: number;
  active: boolean;
  distance_m?: number;
};

export interface Shop {
  id: string;
  name: string;
  offer: string;
  lat: number;
  lng: number;
  radius_m: number;
}

export type Database = {
  public: {
    Tables: {
      reports: {
        Row: ReportRow;
        Insert: ReportInsert;
        Update: ReportUpdate;
        Relationships: [];
      };
    };
    Views: {
      reports_view: {
        Row: Report;
        Relationships: [];
      };
    };
    Functions: {
      find_nearby_shop_offers: {
        Args: { p_lat: number; p_lng: number };
        Returns: {
          id: string;
          name: string;
          offer: string;
          radius_m: number;
          distance_m: number;
        }[];
      };
      find_nearby_users: {
        Args: { p_lat: number; p_lng: number; p_radius_m?: number };
        Returns: {
          user_id: string;
          heading_deg: number | null;
          distance_m: number;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export interface AIAnalysisResult {
  category: ReportCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  is_real: boolean;
  ai_description: string;
  source: 'gemini' | 'fallback';
}

export type RoutingMode = 'normal' | 'emergency';

export interface RouteOption {
  id: string;
  distance: number; // meters
  duration: number; // seconds
  geometry: LatLng[];
  summary?: string;
}

export interface TupleRouteOption {
  id: string;
  distance: number; // meters
  duration: number; // seconds
  geometry: [number, number][]; // [lat, lng][]
  summary?: string;
}

export interface ScoredRoute extends RouteOption {
  blockageCount: number;
  blockingReportIds: string[];
  blockedReports?: string[];
  penalty?: number;
  isBlocked?: boolean;
  timeSavedVsFastest?: number;
  cost: number;
  isBest: boolean;
}

export interface ScoredTupleRoute extends TupleRouteOption {
  blockageCount: number;
  blockingReportIds: string[];
  blockedReports: string[];
  penalty: number;
  cost: number;
  isBlocked: boolean;
  timeSavedVsFastest: number;
  isBest: boolean;
}

export interface NominatimPlace {
  place_id: number;
  display_name: string;
  lat: number;
  lng: number;
}

export interface RouteCandidate {
  id: string;
  coordinates: LatLng[];
  durationSec: number;
  distanceMeters: number;
  summary?: string;
}

export interface ScoredRouteCandidate extends RouteCandidate {
  blockagesHit: number;
  cleanlinessHit: number;
  penaltySec: number;
  totalCostSec: number;
  isRecommended: boolean;
  isCleanerRoute: boolean;
}

export type GeoStatus = 'idle' | 'improving' | 'ready' | 'denied' | 'error';

export interface GeoState {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  status: GeoStatus;
  errorMessage: string | null;
  retry: () => void;
}

export type SubmitState = 'idle' | 'uploading' | 'done' | 'error';

export interface SubmitReportInput {
  image_url: string;
  lat: number;
  lng: number;
  accuracy: number;
  category: CategoryId;
}

export interface SubmitReportResult {
  report: Report;
  source: 'edge-function' | 'direct-insert' | 'demo';
}

export type AppThemeMode = 'light' | 'dark' | 'auto';

export interface AppPreferences {
  theme: AppThemeMode;
  glassBlur: number;
  pushAlerts: boolean;
  slaEscalations: boolean;
  preciseGpsTelemetry: boolean;
  anonymousReporting: boolean;
}

export type AccountRole = 'admin' | 'user';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  provider: 'apple' | 'google' | 'credentials' | 'guest';
  role: AccountRole;
  avatarInitials: string;
}
