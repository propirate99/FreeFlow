import type { ComponentType, ReactNode } from 'react';
import type { AppEvents } from './eventBus';
import type { FeatureFlagKey } from '../config/features';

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

export type LanesBlocked = 'none' | 'partial' | 'full' | 'unknown';
export type ExtentSize = 'small' | 'medium' | 'large';
export type AiStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'rejected';
export type ReportStatus =
  | 'pending_ai'
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';
export type PayoutStatus = 'pending' | 'approved' | 'paid';
export type BusinessSize = 'small' | 'medium' | 'enterprise';
export type ShopCategory = 'cafe' | 'pharmacy' | 'grocery' | 'repair' | 'restaurant' | 'retail';
export type AdTier = 'free' | 'promoted' | 'enterprise';

export type CivicReportStatus = ReportStatus;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_initials: string;
  provider: string;
  reward_points: number;
  verified_reports_count: number;
  total_active_seconds: number;
  last_seen_at: string;
}

export interface AdminDemoSession {
  active: boolean;
  expiresAt: number; // epoch ms (30 min timed session)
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
  user_id?: string | null;
  image_url: string | null;
  after_image_url?: string | null;
  image_hash?: string | null;
  client_id?: string | null;
  lat: number;
  lng: number;
  gps_accuracy: number | null;
  category: CategoryId;
  type: ReportType;
  severity: number;
  is_real?: boolean;
  contains_person?: boolean;
  person_is_main_subject?: boolean;
  ai_description: string | null;
  road_blocked?: boolean;
  cluster_count: number;
  priority: number;
  department: Department | null;
  status: ReportStatus;
  created_at: string;
  assigned_at: string | null;
  resolved_at: string | null;
  sla_due_at?: string | null;
  sla_deadline?: string | null;
  reward_points?: number;
  worker_payout_inr?: number;
  payout_status?: PayoutStatus;
  cluster_id?: string | null;
  ai_source?: 'gemini' | 'mock' | string | null;
  ai_status?: AiStatus;
  user_hint_category?: string | null;
  analyzed_at?: string | null;
  notified_at?: string | null;
  alert_radius_m?: number;
  confidence?: number;
  lanes_blocked?: LanesBlocked;
  extent?: ExtentSize | null;
  likely_temporary?: boolean;
  needs_confirmation?: boolean;
  expires_at?: string | null;
  last_confirmed_at?: string | null;
  confirm_count?: number;
  deny_count?: number;
  verified?: boolean;
  resolution_source?: string | null;
  tile_key?: string | null;
};

export type ReportRow = {
  id: string;
  user_id?: string | null;
  client_id?: string | null;
  image_url: string | null;
  after_image_url?: string | null;
  image_hash?: string | null;
  geom: string;
  gps_accuracy: number | null;
  category: string;
  type: ReportType;
  severity: number;
  is_real?: boolean;
  contains_person?: boolean;
  person_is_main_subject?: boolean;
  confidence?: number;
  lanes_blocked?: LanesBlocked;
  extent?: ExtentSize | null;
  likely_temporary?: boolean;
  needs_confirmation?: boolean;
  expires_at?: string | null;
  last_confirmed_at?: string | null;
  confirm_count?: number;
  deny_count?: number;
  verified?: boolean;
  resolution_source?: string | null;
  tile_key?: string | null;
  ai_description: string | null;
  ai_source?: string | null;
  ai_status?: AiStatus;
  user_hint_category?: string | null;
  analyzed_at?: string | null;
  notified_at?: string | null;
  alert_radius_m?: number;
  road_blocked?: boolean;
  sla_deadline?: string | null;
  reward_points?: number;
  worker_payout_inr?: number;
  payout_status?: PayoutStatus;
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
  client_id?: string | null;
  image_url?: string | null;
  after_image_url?: string | null;
  image_hash?: string | null;
  geom: string;
  gps_accuracy?: number | null;
  category: string;
  type: ReportType;
  severity?: number;
  is_real?: boolean;
  contains_person?: boolean;
  person_is_main_subject?: boolean;
  confidence?: number;
  lanes_blocked?: LanesBlocked;
  extent?: ExtentSize | null;
  likely_temporary?: boolean;
  needs_confirmation?: boolean;
  expires_at?: string | null;
  last_confirmed_at?: string | null;
  confirm_count?: number;
  deny_count?: number;
  verified?: boolean;
  resolution_source?: string | null;
  tile_key?: string | null;
  ai_description?: string | null;
  ai_source?: string | null;
  ai_status?: AiStatus;
  user_hint_category?: string | null;
  analyzed_at?: string | null;
  notified_at?: string | null;
  alert_radius_m?: number;
  road_blocked?: boolean;
  sla_deadline?: string | null;
  reward_points?: number;
  worker_payout_inr?: number;
  payout_status?: PayoutStatus;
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
  category?: string;
  type?: ReportType;
  department?: string | null;
  status?: ReportStatus;
  ai_status?: AiStatus;
  ai_source?: string | null;
  is_real?: boolean;
  contains_person?: boolean;
  person_is_main_subject?: boolean;
  image_url?: string | null;
  confidence?: number;
  lanes_blocked?: LanesBlocked;
  extent?: ExtentSize | null;
  likely_temporary?: boolean;
  needs_confirmation?: boolean;
  expires_at?: string | null;
  last_confirmed_at?: string | null;
  confirm_count?: number;
  deny_count?: number;
  verified?: boolean;
  resolution_source?: string | null;
  road_blocked?: boolean;
  user_hint_category?: string | null;
  analyzed_at?: string | null;
  notified_at?: string | null;
  alert_radius_m?: number;
  assigned_at?: string | null;
  resolved_at?: string | null;
  severity?: number;
  priority?: number;
  ai_description?: string | null;
  after_image_url?: string | null;
  resolution_image_url?: string | null;
  payout_status?: PayoutStatus;
};

export type AreaNotificationRow = {
  id: string;
  report_id: string;
  target_user_id: string | null;
  category: string;
  severity: number;
  title: string;
  body: string;
  radius_m: number;
  geom?: string;
  created_at: string;
};

export type ShopOffer = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  offer: string;
  offer_title?: string;
  promo_code?: string;
  category?: ShopCategory;
  business_size?: BusinessSize;
  ad_tier?: AdTier;
  price_inr?: number;
  radius_m: number;
  active: boolean;
  distance_m?: number;
};

export type ShopInsert = {
  name: string;
  offer: string;
  offer_title?: string;
  promo_code?: string;
  category?: ShopCategory;
  business_size?: BusinessSize;
  radius_m?: number;
  ad_tier?: AdTier;
  price_inr?: number;
  active?: boolean;
  geom: string;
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
      shops: {
        Row: ShopInsert & { id: string; created_at: string };
        Insert: ShopInsert;
        Update: Partial<ShopInsert>;
        Relationships: [];
      };
      area_notifications: {
        Row: AreaNotificationRow;
        Insert: Omit<AreaNotificationRow, 'id' | 'created_at'>;
        Update: Partial<AreaNotificationRow>;
        Relationships: [];
      };
      route_watches: {
        Row: {
          client_id: string;
          polyline: LatLng[];
          active_until: string;
          created_at: string;
        };
        Insert: {
          client_id: string;
          polyline: LatLng[];
          active_until: string;
        };
        Update: {
          polyline?: LatLng[];
          active_until?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          client_id: string;
          subscription: Record<string, unknown>;
          geom?: string | null;
          created_at: string;
        };
        Insert: {
          client_id: string;
          subscription: Record<string, unknown>;
          geom?: string | null;
        };
        Update: {
          subscription?: Record<string, unknown>;
          geom?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string | null;
          full_name: string | null;
          avatar_initials: string;
          provider: string;
          reward_points: number;
          verified_reports_count: number;
          total_active_seconds: number;
          last_seen_at: string;
          created_at: string;
        };
        Insert: {
          id: string;
          email?: string | null;
          full_name?: string | null;
          avatar_initials?: string;
          provider?: string;
          reward_points?: number;
          verified_reports_count?: number;
          total_active_seconds?: number;
          last_seen_at?: string;
        };
        Update: {
          email?: string | null;
          full_name?: string | null;
          avatar_initials?: string;
          provider?: string;
          reward_points?: number;
          verified_reports_count?: number;
          total_active_seconds?: number;
          last_seen_at?: string;
        };
        Relationships: [];
      };
      user_sessions: {
        Row: {
          id: string;
          user_id: string;
          started_at: string;
          last_active_at: string;
          duration_seconds: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          started_at?: string;
          last_active_at?: string;
          duration_seconds?: number;
        };
        Update: {
          last_active_at?: string;
          duration_seconds?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      reports_view: {
        Row: Report;
        Relationships: [];
      };
      shops_view: {
        Row: ShopOffer & { created_at: string };
        Relationships: [];
      };
    };
    Functions: {
      nearest_shop_offer: {
        Args: { p_lat: number; p_lng: number };
        Returns: ShopOffer[];
      };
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
      upsert_location: {
        Args: {
          p_user: string;
          p_lat: number;
          p_lng: number;
          p_heading?: number | null;
          p_speed?: number | null;
        };
        Returns: undefined;
      };
      vote_report: {
        Args: {
          p_id: string;
          p_client: string;
          p_vote: 'still_there' | 'cleared';
        };
        Returns: ReportRow;
      };
      delete_my_data: {
        Args: {
          p_client_id: string;
        };
        Returns: undefined;
      };
      record_session_heartbeat: {
        Args: {
          p_session_id: string;
          p_delta_seconds?: number;
        };
        Returns: undefined;
      };
      resolve_report: {
        Args: {
          p_id: string;
          p_after_url?: string | null;
        };
        Returns: ReportRow;
      };
      reports_near: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_radius_m?: number;
        };
        Returns: Report[];
      };
      users_near_point: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_radius_m?: number;
        };
        Returns: {
          user_id: string;
          heading: number | null;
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
  cleanlinessCount?: number;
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
  cleanlinessCount?: number;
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
  speed?: number | null;
  status: GeoStatus;
  errorMessage: string | null;
  retry: () => void;
}

export type SubmitState = 'idle' | 'uploading' | 'done' | 'error';

export interface SubmitReportInput {
  image_url: string;
  image_base64?: string;
  lat: number;
  lng: number;
  accuracy: number;
  category?: CategoryId | null;
  user_lanes_blocked?: LanesBlocked;
  image_hash?: string;
  client_id?: string;
  user_id?: string | null;
}

export interface FeatureNavItem {
  id: string;
  label: string;
  path: string;
  icon: ReactNode;
}

export interface FeatureRouteDef {
  path: string;
  element: ReactNode;
}

export interface RegistryMapLayerProps {
  reports: Report[];
  userLocation: LatLng;
}

export type FeatureEventHandlers = {
  [K in keyof AppEvents]?: (payload: AppEvents[K]) => void;
};

export interface Feature {
  id: FeatureFlagKey | string;
  label?: string;
  icon?: string;
  order?: number;
  enabled?: boolean;
  routes: FeatureRouteDef[];
  navItem?: FeatureNavItem;
  mapLayers?: ComponentType<RegistryMapLayerProps>[];
  onEvent?: FeatureEventHandlers;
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
