import type {
  AiChatResponse,
  AlertItem,
  AvailabilityStatus,
  ComplaintItem,
  Equipment,
  Establishment,
  EstablishmentDetail,
  HcpSimulationResult,
  HealthResponse,
  ReviewItem,
  RoutingRecommendation,
  ServiceAvailability,
  SummaryResponse,
  TerritorialStatsResponse,
} from "./types";

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    throw new Error(`Erreur API (${res.status}) sur ${url}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => fetchJson<HealthResponse>("/api/v1/health"),
  getEstablishments: () => fetchJson<Establishment[]>("/api/v1/establishments"),
  getEstablishmentDetail: (id: number) =>
    fetchJson<EstablishmentDetail>(`/api/v1/establishments/${id}`),
  getTerritorialStats: () => fetchJson<TerritorialStatsResponse>("/api/v1/territorial-stats"),
  getAlerts: () => fetchJson<AlertItem[]>("/api/v1/alerts"),
  getSummary: () => fetchJson<SummaryResponse>("/api/v1/summary"),
  getRoutingRecommendation: (params: {
    serviceCode: string;
    originLat: number;
    originLng: number;
    province?: string;
  }) => {
    const qs = new URLSearchParams({
      service_code: params.serviceCode,
      origin_lat: String(params.originLat),
      origin_lng: String(params.originLng),
    });
    if (params.province) qs.set("province", params.province);
    return fetchJson<RoutingRecommendation>(`/api/v1/routing/recommend?${qs.toString()}`);
  },
  createReview: (
    establishmentId: number,
    payload: { author_name: string; service_name: string; rating: number; comment: string }
  ) =>
    fetchJson<ReviewItem>(`/api/v1/establishments/${establishmentId}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  createComplaint: (
    establishmentId: number,
    payload: { citizen_name: string; service_name: string; category: string; description: string }
  ) =>
    fetchJson<ComplaintItem>(`/api/v1/establishments/${establishmentId}/complaints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateServiceAvailability: (
    availabilityId: number,
    payload: {
      status: AvailabilityStatus;
      wait_time_min?: number;
      note?: string;
      updated_by: string;
    }
  ) =>
    fetchJson<ServiceAvailability>(`/api/v1/staff/service-availability/${availabilityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateEquipmentStatus: (
    equipmentId: number,
    payload: {
      status: AvailabilityStatus;
      breakdown_reason?: string;
      estimated_repair_date?: string;
      updated_by: string;
    }
  ) =>
    fetchJson<Equipment>(`/api/v1/staff/equipments/${equipmentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  declareEquipmentBreakdown: (
    establishmentId: number,
    payload: {
      name: string;
      equipment_type: "Scanner" | "IRM" | "Bloc" | "Laboratoire" | "Radiologie" | "Monitoring";
      status: AvailabilityStatus;
      breakdown_reason: string;
      estimated_repair_date?: string;
      updated_by: string;
    }
  ) =>
    fetchJson<Equipment>(`/api/v1/staff/establishments/${establishmentId}/equipments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  publishAlert: (
    establishmentId: number,
    payload: {
      severity: "info" | "warning" | "critical";
      title: string;
      message: string;
      published_by: string;
    }
  ) =>
    fetchJson<AlertItem>(`/api/v1/staff/establishments/${establishmentId}/alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  toggleAlert: (alertId: number, isActive: boolean) =>
    fetchJson<AlertItem>(`/api/v1/staff/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: isActive }),
    }),
  updateComplaint: (
    complaintId: number,
    payload: {
      status: "Reçue" | "En cours" | "Résolue";
      response_note?: string;
      handled_by: string;
    }
  ) =>
    fetchJson<ComplaintItem>(`/api/v1/staff/complaints/${complaintId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  simulateImplantation: (payload: { province: string; facility_type: "CSR2" | "CSU1" | "CHP" }) =>
    fetchJson<HcpSimulationResult>("/api/v1/hcp/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  aiChat: (payload: {
    mode: "patient" | "hcp";
    message: string;
    origin_lat?: number;
    origin_lng?: number;
  }) =>
    fetchJson<AiChatResponse>("/api/v1/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
