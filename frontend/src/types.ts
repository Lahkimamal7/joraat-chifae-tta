export type AvailabilityStatus = "Disponible" | "Perturbé" | "Indisponible";

export type SpaceMode = "patient" | "staff" | "hcp";

export interface ServiceAvailability {
  id: number;
  service_id: number;
  code: string;
  name: string;
  category: string;
  min_tier: string;
  status: AvailabilityStatus;
  wait_time_min: number;
  note: string | null;
  updated_by: string;
  updated_at: string;
}

export interface Equipment {
  id: number;
  establishment_id: number;
  service_id: number | null;
  name: string;
  equipment_type: string;
  status: AvailabilityStatus;
  breakdown_reason: string | null;
  reported_at: string | null;
  estimated_repair_date: string | null;
  updated_at: string;
}

export interface Establishment {
  id: number;
  code: string;
  name: string;
  tier: string;
  tier_label: string;
  province: string;
  commune: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  beds_count: number;
  is_24h: boolean;
  overall_status: AvailabilityStatus;
  last_certified_at: string;
  services: ServiceAvailability[];
  equipments: Equipment[];
  active_alerts_count: number;
  avg_rating: number | null;
  reviews_count: number;
}

export interface AlertItem {
  id: number;
  establishment_id: number;
  establishment_name: string;
  establishment_tier: string;
  province: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  is_active: boolean;
  published_by: string;
  created_at: string;
}

export interface TerritorialStat {
  id: number;
  province: string;
  code_hcp: string;
  population_total: number;
  population_urban: number;
  population_rural: number;
  urban_share_pct: number;
  rural_share_pct: number;
  households: number;
  avg_road_access_min: number;
  rai_score: number;
  center_lat: number;
  center_lng: number;
  area_km2: number;
  poverty_rate_pct: number;
  desert_risk: "Faible" | "Modéré" | "Élevé" | "Critique";
  facilities_count: number;
}

export interface TerritorialStatsResponse {
  region: string;
  population_total: number;
  population_urban: number;
  population_rural: number;
  rural_share_pct: number;
  avg_rai_score: number;
  avg_road_access_min: number;
  provinces_count: number;
  provinces: TerritorialStat[];
}

export interface HealthResponse {
  status: string;
  platform: string;
  region: string;
  population_rgph_2024: number;
  counts: Record<string, number>;
}

export interface SummaryResponse {
  total_establishments: number;
  by_tier: Record<string, number>;
  by_overall_status: Record<string, number>;
  equipments_total: number;
  equipments_by_status: Record<string, number>;
  equipment_availability_pct: number;
  complaints_by_status: Record<string, number>;
  avg_satisfaction: number;
  total_reviews: number;
}

export interface ReviewItem {
  id: number;
  establishment_id: number;
  author_name: string;
  service_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface ComplaintItem {
  id: number;
  establishment_id: number;
  citizen_name: string;
  service_name: string;
  category: string;
  description: string;
  status: "Reçue" | "En cours" | "Résolue";
  response_note: string | null;
  handled_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EstablishmentDetail extends Establishment {
  alerts: AlertItem[];
  reviews: ReviewItem[];
  complaints: ComplaintItem[];
}

export interface RoutingCandidate {
  id: number;
  code: string;
  name: string;
  tier: string;
  tier_label: string;
  province: string;
  commune: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  beds_count: number;
  is_24h: boolean;
  overall_status: AvailabilityStatus;
  service_status: AvailabilityStatus;
  service_wait_min: number;
  service_note: string | null;
  service_updated_at: string;
  road_distance_km: number;
  travel_time_min: number;
  total_eta_min: number;
}

export interface RoutingRecommendation {
  origin: { latitude: number; longitude: number };
  service_code: string;
  service_name: string;
  province_filter: string | null;
  rerouted: boolean;
  reroute_reason: string | null;
  blocked_facility: RoutingCandidate | null;
  recommended_facility: RoutingCandidate | null;
  route_points: [number, number][];
  blocked_route_points: [number, number][];
  candidates: RoutingCandidate[];
}

export interface OriginPoint {
  id: string;
  label: string;
  province: string;
  lat: number;
  lng: number;
}

export interface HcpSimulationResult {
  province: string;
  facility_type: "CSR2" | "CSU1" | "CHP";
  facility_label: string;
  current: {
    population_total: number;
    population_rural: number;
    rural_share_pct: number;
    rai_score: number;
    avg_road_access_min: number;
    desert_risk: "Faible" | "Modéré" | "Élevé" | "Critique";
    facilities_count: number;
  };
  projected: {
    rai_score: number;
    avg_road_access_min: number;
    desert_risk: "Faible" | "Modéré" | "Élevé" | "Critique";
    facilities_count: number;
  };
  gains: {
    newly_covered_population: number;
    rai_gain_pct: number;
    travel_time_reduction_min: number;
    estimated_investment_mdh: number;
  };
  simulated_location: {
    latitude: number;
    longitude: number;
    zone_label: string;
  };
  recommendation: string;
}

export interface AiRouteAction {
  type: "route";
  service_code: string;
  service_name: string;
  origin_id: string | null;
  facility_id: number;
  facility_name: string;
  province: string;
  travel_time_min: number;
  road_distance_km: number;
  rerouted: boolean;
}

export interface AiSimulateAction {
  type: "simulate";
  province: string;
  facility_type: "CSR2" | "CSU1" | "CHP";
}

export interface AiMetricPill {
  label: string;
  value: string;
  tone: "info" | "success" | "warning" | "danger";
}

export interface AiChatResponse {
  mode: "patient" | "hcp";
  engine: string;
  reply: string;
  detected?: {
    service_code: string;
    service_name: string;
    province: string | null;
    care_tier_advice: string;
  };
  metrics?: AiMetricPill[];
  action?: AiRouteAction | AiSimulateAction | null;
  disclaimer?: string;
}
