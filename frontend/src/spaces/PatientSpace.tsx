import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MapPin,
  Navigation,
  Route,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import { api } from "../api";
import { FacilityDetailPanel } from "../components/FacilityDetailPanel";
import { PatientAiCopilot } from "../components/PatientAiCopilot";
import { PatientMap } from "../components/PatientMap";
import { StatusBadge } from "../components/StatusBadge";
import type {
  AiRouteAction,
  AlertItem,
  Establishment,
  OriginPoint,
  RoutingRecommendation,
  TerritorialStatsResponse,
} from "../types";

interface PatientSpaceProps {
  establishments: Establishment[];
  alerts: AlertItem[];
  territorial: TerritorialStatsResponse | null;
  mobileFrame: boolean;
  onRefreshData: () => void;
}

const SPECIALTIES = [
  { code: "URGENCES", label: "Urgences" },
  { code: "SCANNER", label: "Scanner" },
  { code: "IRM", label: "IRM" },
  { code: "MATERNITE", label: "Maternité" },
  { code: "PEDIATRIE", label: "Pédiatrie" },
  { code: "CARDIOLOGIE", label: "Cardiologie" },
];

const TTA_ORIGINS: OriginPoint[] = [
  { id: "tanger", label: "Tanger — Centre-ville", province: "Tanger-Assilah", lat: 35.7673, lng: -5.8037 },
  { id: "tetouan", label: "Tétouan — Centre", province: "Tétouan", lat: 35.5711, lng: -5.3724 },
  { id: "fnideq", label: "Fnideq / M'diq", province: "M'diq-Fnideq", lat: 35.845, lng: -5.357 },
  { id: "anjra", label: "Fahs-Anjra — Khmiss Anjra", province: "Fahs-Anjra", lat: 35.66, lng: -5.515 },
  { id: "larache", label: "Larache — Centre", province: "Larache", lat: 35.1932, lng: -6.1557 },
  { id: "chefchaouen", label: "Chefchaouen — Médina", province: "Chefchaouen", lat: 35.1688, lng: -5.2636 },
  { id: "ouezzane", label: "Ouezzane — Centre", province: "Ouezzane", lat: 34.7973, lng: -5.5822 },
  { id: "alhoceima", label: "Al Hoceima — Centre", province: "Al Hoceima", lat: 35.247, lng: -3.932 },
  { id: "ketama", label: "Ketama — Zone rurale Rif", province: "Al Hoceima", lat: 34.885, lng: -4.622 },
];

const QUICK_SCENARIOS = [
  {
    id: "scanner-tanger",
    label: "Urgence Scanner Tanger",
    badge: "Réorientation live",
    service: "SCANNER",
    originId: "tanger",
    province: "",
    lat: 35.67,
    lng: -5.58,
    zoom: 10,
  },
  {
    id: "maternite-chefchaouen",
    label: "Maternité Chefchaouen",
    badge: "Zone Rif",
    service: "MATERNITE",
    originId: "chefchaouen",
    province: "Chefchaouen",
    lat: 35.15,
    lng: -5.25,
    zoom: 11,
  },
  {
    id: "pediatrie-alhoceima",
    label: "Pédiatrie Al Hoceima",
    badge: "Hôpitaux + CSR",
    service: "PEDIATRIE",
    originId: "alhoceima",
    province: "Al Hoceima",
    lat: 35.22,
    lng: -3.95,
    zoom: 11,
  },
];

export function PatientSpace({
  establishments,
  alerts,
  territorial,
  mobileFrame,
  onRefreshData,
}: PatientSpaceProps) {
  const [selectedService, setSelectedService] = useState("URGENCES");
  const [originId, setOriginId] = useState("tanger");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [routing, setRouting] = useState<RoutingRecommendation | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [selectedFacilityId, setSelectedFacilityId] = useState<number | null>(null);
  const [activeScenario, setActiveScenario] = useState<string | null>(null);
  const [highlightDetail, setHighlightDetail] = useState(false);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const handleOpenFacilityDetail = (id: number) => {
    setSelectedFacilityId(id);
    setHighlightDetail(true);
    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    window.setTimeout(() => setHighlightDetail(false), 1200);
  };
  const [mapFocus, setMapFocus] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);

  const origin = useMemo(
    () => TTA_ORIGINS.find((o) => o.id === originId) ?? TTA_ORIGINS[0],
    [originId]
  );

  const provincesList = useMemo(
    () => (territorial?.provinces ?? []).map((p) => p.province),
    [territorial]
  );

  useEffect(() => {
    let active = true;
    async function computeRoute() {
      setRoutingLoading(true);
      try {
        const res = await api.getRoutingRecommendation({
          serviceCode: selectedService,
          originLat: origin.lat,
          originLng: origin.lng,
          province: provinceFilter || undefined,
        });
        if (!active) return;
        setRouting(res);
        if (res.recommended_facility) {
          setSelectedFacilityId(res.recommended_facility.id);
        }
      } finally {
        if (active) setRoutingLoading(false);
      }
    }
    computeRoute();
    return () => {
      active = false;
    };
  }, [selectedService, origin, provinceFilter]);

  const filteredEstablishments = useMemo(() => {
    if (!provinceFilter) return establishments;
    return establishments.filter(
      (e) =>
        e.province === provinceFilter ||
        e.id === routing?.recommended_facility?.id ||
        e.id === routing?.blocked_facility?.id
    );
  }, [establishments, provinceFilter, routing]);

  const rec = routing?.recommended_facility;
  const blocked = routing?.blocked_facility;

  const handleApplyAiRoute = (action: AiRouteAction) => {
    setSelectedService(action.service_code);
    if (action.origin_id) {
      setOriginId(action.origin_id);
    }
    setProvinceFilter("");
    setSelectedFacilityId(action.facility_id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleApplyScenario = (sc: (typeof QUICK_SCENARIOS)[number]) => {
    setActiveScenario(sc.id);
    setSelectedService(sc.service);
    setOriginId(sc.originId);
    setProvinceFilter(sc.province);
    setMapFocus({ lat: sc.lat, lng: sc.lng, zoom: sc.zoom, nonce: Date.now() });
  };

  const content = (
    <div className="space-y-5">
      <section className="glass-card animate-fade-up p-5 sm:p-6">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F7F6] px-3 py-1 text-[11px] font-semibold text-[#0F5C5C]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Parcours Patient • Orientation Bienveillante
          </span>
          <h1 className="font-heading mt-2.5 text-xl font-bold tracking-tight text-[#1C1917] sm:text-2xl">
            De quel soin avez-vous besoin aujourd'hui ?
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Orientation en temps réel vers les équipes médicales disponibles dans la région Tanger-Tétouan-Al Hoceima.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-stone-200/70 py-3.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[#0F5C5C]">
            <Zap className="h-3.5 w-3.5 text-[#D97706]" />
            Scénarios rapides :
          </span>
          {QUICK_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => handleApplyScenario(sc)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                activeScenario === sc.id
                  ? "border-[#0F5C5C] bg-[#0F5C5C] text-white shadow-sm"
                  : "border-stone-200 bg-[#FAF8F5] text-[#1C1917] hover:border-[#0F5C5C]/40 hover:bg-[#F0F7F6]"
              }`}
            >
              <span>{sc.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  activeScenario === sc.id
                    ? "bg-white/20 text-white"
                    : "bg-white text-[#0F5C5C]"
                }`}
              >
                {sc.badge}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {SPECIALTIES.map((sp) => (
            <button
              key={sp.code}
              type="button"
              onClick={() => setSelectedService(sp.code)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                selectedService === sp.code
                  ? "border-[#0F5C5C] bg-[#0F5C5C] text-white shadow-sm"
                  : "border-stone-200 bg-white text-[#57534E] hover:border-[#0F5C5C]/40 hover:bg-[#F0F7F6] hover:text-[#0F5C5C]"
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="font-semibold text-[#57534E]">Votre point de départ</span>
            <select
              value={originId}
              onChange={(e) => setOriginId(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-medium text-[#1C1917] focus:border-[#0F5C5C] focus:bg-white focus:outline-none"
            >
              {TTA_ORIGINS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} ({o.province})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-[#57534E]">Zone géographique</span>
            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-medium text-[#1C1917] focus:border-[#0F5C5C] focus:bg-white focus:outline-none"
            >
              <option value="">Toute la région TTA (8 provinces)</option>
              {provincesList.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {routing && rec && (
        <section className="animate-fade-up stagger-1 space-y-3">
          {routing.rerouted && blocked && (
            <div className="rounded-3xl border border-orange-200/80 bg-[#FFF7ED] p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#E07A5F]/15 text-[#C2410C]">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="flex-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-sm font-semibold text-[#C2410C]">
                      Service temporairement indisponible au {blocked.name} — Nous vous guidons vers le {rec.name} (équipe disponible)
                    </span>
                    <StatusBadge status={blocked.service_status} compact />
                  </div>
                  <p className="mt-1 text-[#57534E]">{routing.reroute_reason}</p>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200/80 bg-[#ECFDF5] p-5 shadow-[0_8px_30px_rgba(28,25,23,0.04)]">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F5C5C] text-white shadow-sm">
                <Navigation className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="kpi-num text-xs font-bold uppercase tracking-wide text-[#15803D]">
                    {routing.service_name} disponible — {rec.travel_time_min} min
                  </span>
                  <span className="kpi-num rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5C5C]">
                    {rec.road_distance_km} km • Attente ~{rec.service_wait_min} min
                  </span>
                </div>
                <p className="font-heading mt-1 text-base font-bold text-[#1C1917]">
                  {rec.name}{" "}
                  <span className="text-xs font-medium text-[#57534E]">
                    ({rec.tier} • {rec.province})
                  </span>
                </p>
                {rec.service_note && (
                  <p className="mt-0.5 text-xs text-[#57534E]">{rec.service_note}</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleOpenFacilityDetail(rec.id)}
              className="inline-flex items-center gap-2 rounded-full bg-[#0F5C5C] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0B4747]"
            >
              <Route className="h-3.5 w-3.5" />
              <span>Voir la fiche complète</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      <div className={mobileFrame ? "space-y-4" : "animate-fade-up stagger-2 grid gap-4 lg:grid-cols-3"}>
        <div className={mobileFrame ? "" : "lg:col-span-2"}>
          <PatientMap
            establishments={filteredEstablishments}
            provinces={territorial?.provinces ?? []}
            alerts={alerts}
            selectedServiceCode={selectedService}
            origin={origin}
            routing={routing}
            selectedFacilityId={selectedFacilityId}
            onSelectFacility={setSelectedFacilityId}
            onOpenFacilityDetail={handleOpenFacilityDetail}
            focusRequest={mapFocus}
            compact={mobileFrame}
          />
        </div>

        <aside className="glass-card flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-stone-200/70 bg-[#FAF8F5] px-5 py-3.5">
            <h2 className="font-heading text-xs font-bold uppercase tracking-wide text-[#57534E]">
              Établissements à proximité ({routing?.candidates.length ?? 0})
            </h2>
            {routingLoading && (
              <span className="text-[11px] font-semibold text-[#0F5C5C]">Calcul...</span>
            )}
          </div>
          <div className="max-h-[440px] divide-y divide-stone-100 overflow-y-auto">
            {(routing?.candidates ?? []).map((cand) => {
              const isRec = rec?.id === cand.id;
              const isSelected = selectedFacilityId === cand.id;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => handleOpenFacilityDetail(cand.id)}
                  className={`w-full px-5 py-3.5 text-left transition ${
                    isSelected ? "bg-[#F0F7F6]" : "hover:bg-[#FAF8F5]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-[#F0F7F6] px-2 py-0.5 text-[10px] font-bold text-[#0F5C5C]">
                          {cand.tier}
                        </span>
                        {isRec && (
                          <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                            Conseillé
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#1C1917]">{cand.name}</p>
                    </div>
                    <StatusBadge status={cand.service_status} compact />
                  </div>
                  <div className="kpi-num mt-1.5 flex items-center gap-3 text-[11px] text-[#57534E]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1C1917]">
                      <Clock className="h-3 w-3 text-[#0F5C5C]" />
                      {cand.travel_time_min} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {cand.road_distance_km} km
                    </span>
                    <span>{cand.province}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      <div
        ref={detailRef}
        className={`scroll-mt-28 rounded-3xl transition-all duration-500 ${
          highlightDetail ? "ring-4 ring-[#0F5C5C]/25" : ""
        }`}
      >
        <FacilityDetailPanel
          facilityId={selectedFacilityId}
          onDataChanged={onRefreshData}
        />
      </div>

      <PatientAiCopilot
        origin={origin}
        mobileFrame={mobileFrame}
        onApplyRoute={handleApplyAiRoute}
      />
    </div>
  );

  if (!mobileFrame) {
    return content;
  }

  return (
    <div className="flex justify-center py-2">
      <div className="w-full max-w-[400px] overflow-hidden rounded-[2.25rem] border-[8px] border-slate-800 bg-slate-100 shadow-2xl">
        <div className="flex items-center justify-between bg-slate-800 px-5 py-1.5 text-[11px] font-medium text-white">
          <span>13:05</span>
          <span className="h-3 w-20 rounded-full bg-slate-950" />
          <span>4G · TTA</span>
        </div>
        <div className="max-h-[78vh] overflow-y-auto p-3 [&_.lg\:grid-cols-2]:grid-cols-1">
          {content}
        </div>
      </div>
    </div>
  );
}
