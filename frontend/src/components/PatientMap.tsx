import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Crosshair, Layers } from "lucide-react";
import type {
  AlertItem,
  AvailabilityStatus,
  Establishment,
  OriginPoint,
  RoutingRecommendation,
  TerritorialStat,
} from "../types";

interface PatientMapProps {
  establishments: Establishment[];
  provinces: TerritorialStat[];
  alerts: AlertItem[];
  selectedServiceCode: string;
  origin: OriginPoint;
  routing: RoutingRecommendation | null;
  selectedFacilityId: number | null;
  onSelectFacility: (id: number) => void;
  onOpenFacilityDetail?: (id: number) => void;
  focusRequest?: { lat: number; lng: number; zoom: number; nonce: number } | null;
  compact?: boolean;
}

const HOSPITAL_TIERS = new Set(["CHI", "CHR", "CHP", "HP"]);
const URBAN_TIERS = new Set(["CSU1", "CSU2", "CRSR", "CDTMR", "LSP"]);
const RURAL_TIERS = new Set(["CSR1", "CSR2", "DR"]);

type CategoryFilter = "all" | "hospitals" | "urban" | "rural";

const STATUS_COLOR: Record<AvailabilityStatus, string> = {
  Disponible: "#15803D",
  Perturbé: "#D97706",
  Indisponible: "#E07A5F",
};

const RISK_COLOR: Record<TerritorialStat["desert_risk"], string> = {
  Faible: "#15803D",
  Modéré: "#0F5C5C",
  Élevé: "#D97706",
  Critique: "#E07A5F",
};

const STADIA_KEY = (import.meta.env.VITE_STADIA_API_KEY || "").trim();
const STADIA_TILES = STADIA_KEY
  ? `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${STADIA_KEY}`
  : "";
const CARTO_TILES = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const PRIMARY_TILES = STADIA_TILES || CARTO_TILES;
const FALLBACK_TILES = STADIA_TILES
  ? CARTO_TILES
  : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

function createFacilityIcon(
  tier: string,
  status: AvailabilityStatus,
  hasAlert: boolean,
  isSelected: boolean,
  isRecommended: boolean
) {
  const color = STATUS_COLOR[status] ?? "#1E5B84";
  const ring = isRecommended
    ? "0 0 0 4px rgba(16,185,129,0.4)"
    : isSelected
    ? "0 0 0 4px rgba(30,91,132,0.4)"
    : "0 3px 8px rgba(15,23,42,0.35)";
  const pulseClass =
    status === "Indisponible"
      ? "radar-pulse-red"
      : status === "Perturbé"
      ? "radar-pulse-amber"
      : "";
  const alertDot = hasAlert
    ? `<span style="position:absolute;top:-4px;right:-4px;width:10px;height:10px;border-radius:9999px;background:#EF4444;border:2px solid #fff;"></span>`
    : "";
  return L.divIcon({
    className: "custom-facility-marker",
    html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div class="${pulseClass}" style="position:relative;display:flex;align-items:center;gap:4px;padding:3px 8px;height:26px;border-radius:9999px;background:${color};color:#fff;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:${ring};white-space:nowrap;">
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>
        <span>${tier}</span>${alertDot}
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${color};margin-top:-1px;"></div>
    </div>`,
    iconSize: [52, 32],
    iconAnchor: [26, 32],
  });
}

function createOriginIcon() {
  return L.divIcon({
    className: "custom-origin-marker",
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#0F5C5C;border:3px solid #fff;box-shadow:0 0 0 4px rgba(15,92,92,0.3);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function haversineRoadEstimate(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = 6371;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const km = Math.max(0.8, Number((2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.28).toFixed(1)));
  const min = Math.max(4, Math.round((km / 50) * 60));
  return { km, min };
}

function MapController({
  onZoomChange,
  flyTarget,
  compact,
}: {
  onZoomChange: (zoom: number) => void;
  flyTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  compact: boolean;
}) {
  const map = useMap();

  useMapEvents({
    zoomend: () => {
      onZoomChange(map.getZoom());
    },
  });

  useEffect(() => {
    map.invalidateSize();
    const t1 = window.setTimeout(() => map.invalidateSize(), 120);
    const t2 = window.setTimeout(() => map.invalidateSize(), 360);
    const onResize = () => map.invalidateSize();
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", onResize);
    };
  }, [map, compact]);

  useEffect(() => {
    if (!flyTarget) return;
    map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom, { duration: 0.7 });
  }, [flyTarget, map]);

  return null;
}

export function PatientMap({
  establishments,
  provinces,
  alerts,
  selectedServiceCode,
  origin,
  routing,
  selectedFacilityId,
  onSelectFacility,
  onOpenFacilityDetail,
  focusRequest,
  compact = false,
}: PatientMapProps) {
  const [zoom, setZoom] = useState(9);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [useOsmFallback, setUseOsmFallback] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (focusRequest) {
      setFlyTarget(focusRequest);
    }
  }, [focusRequest]);

  const alertsByEst = useMemo(() => {
    const map = new Map<number, AlertItem[]>();
    for (const a of alerts) {
      const list = map.get(a.establishment_id) ?? [];
      list.push(a);
      map.set(a.establishment_id, list);
    }
    return map;
  }, [alerts]);

  const zoomLayer = useMemo(() => {
    if (zoom <= 9) {
      return {
        label: "Vue Macro Régionale (8 Provinces RGPH 2024)",
        badgeClass: "bg-[#1E5B84] text-white",
        mode: "macro" as const,
      };
    }
    if (zoom <= 11) {
      return {
        label: "Vue Provinciale (CHR / CHP / HP)",
        badgeClass: "bg-emerald-700 text-white",
        mode: "provincial" as const,
      };
    }
    return {
      label: "Vue Locale Détaillée (CSU / CSR / DR & Services)",
      badgeClass: "bg-slate-900 text-white",
      mode: "local" as const,
    };
  }, [zoom]);

  const categoryFiltered = useMemo(() => {
    if (categoryFilter === "hospitals") {
      return establishments.filter(
        (e) =>
          HOSPITAL_TIERS.has(e.tier) ||
          e.id === routing?.recommended_facility?.id ||
          e.id === routing?.blocked_facility?.id
      );
    }
    if (categoryFilter === "urban") {
      return establishments.filter(
        (e) =>
          URBAN_TIERS.has(e.tier) ||
          e.id === routing?.recommended_facility?.id ||
          e.id === routing?.blocked_facility?.id
      );
    }
    if (categoryFilter === "rural") {
      return establishments.filter(
        (e) =>
          RURAL_TIERS.has(e.tier) ||
          e.id === routing?.recommended_facility?.id ||
          e.id === routing?.blocked_facility?.id
      );
    }
    return establishments;
  }, [establishments, categoryFilter, routing]);

  const visibleFacilities = useMemo(() => {
    if (zoomLayer.mode === "macro") {
      const keyIds = new Set<number>();
      if (routing?.recommended_facility) keyIds.add(routing.recommended_facility.id);
      if (routing?.blocked_facility) keyIds.add(routing.blocked_facility.id);
      return categoryFiltered.filter((e) => keyIds.has(e.id));
    }
    return categoryFiltered;
  }, [categoryFiltered, zoomLayer.mode, routing]);

  const getFacilityStatus = (est: Establishment): AvailabilityStatus => {
    const svc = est.services.find((s) => s.code === selectedServiceCode);
    return svc ? svc.status : est.overall_status;
  };

  const triggerFly = (lat: number, lng: number, targetZoom: number) => {
    setFlyTarget({ lat, lng, zoom: targetZoom, nonce: Date.now() });
  };

  const rec = routing?.recommended_facility;
  const blocked = routing?.blocked_facility;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-[0_8px_30px_rgba(28,25,23,0.04)]">
      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 bg-[#FAF8F5] px-3.5 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `Tous (${establishments.length})` },
              { id: "hospitals", label: "Hôpitaux CHR/CHP/HP" },
              { id: "urban", label: "Centres Urbains CSU" },
              { id: "rural", label: "Centres Ruraux CSR/DR" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                setCategoryFilter(chip.id);
                if (zoom < 10 && chip.id !== "all") {
                  triggerFly(35.35, -5.25, 10);
                }
              }}
              className={`rounded-full border px-2.5 py-1 font-semibold transition ${
                categoryFilter === chip.id
                  ? "border-[#0F5C5C] bg-[#0F5C5C] text-white"
                  : "border-stone-200 bg-white text-[#57534E] hover:border-[#0F5C5C]/40 hover:text-[#0F5C5C]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <span className="kpi-num font-semibold text-[#0F5C5C]">
          {visibleFacilities.length} affichés
        </span>
      </div>

      <div className="relative">
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-[400] flex flex-wrap items-center justify-between gap-2">
        <div
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold shadow-md ${zoomLayer.badgeClass}`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>
            Zoom {zoom} · {zoomLayer.label}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 p-1 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur">
          <button
            type="button"
            onClick={() => triggerFly(35.35, -5.45, 9)}
            className={`rounded-full px-2 py-0.5 transition ${
              zoom <= 9 ? "bg-[#1E5B84] text-white" : "hover:bg-slate-100"
            }`}
          >
            Z9 Régional
          </button>
          <button
            type="button"
            onClick={() => triggerFly(origin.lat, origin.lng, 11)}
            className={`rounded-full px-2 py-0.5 transition ${
              zoom >= 10 && zoom <= 11 ? "bg-[#1E5B84] text-white" : "hover:bg-slate-100"
            }`}
          >
            Z11 Provincial
          </button>
          <button
            type="button"
            onClick={() =>
              triggerFly(rec?.latitude ?? origin.lat, rec?.longitude ?? origin.lng, 13)
            }
            className={`rounded-full px-2 py-0.5 transition ${
              zoom >= 12 ? "bg-[#1E5B84] text-white" : "hover:bg-slate-100"
            }`}
          >
            Z13 Local
          </button>
          {rec && (
            <button
              type="button"
              onClick={() =>
                triggerFly(
                  (origin.lat + rec.latitude) / 2,
                  (origin.lng + rec.longitude) / 2,
                  routing?.rerouted ? 10 : 12
                )
              }
              className="ml-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 hover:bg-emerald-100"
              title="Centrer sur l'itinéraire"
            >
              <Crosshair className="h-3 w-3" />
              <span className="hidden sm:inline">Itinéraire</span>
            </button>
          )}
        </div>
      </div>

      <div className={compact ? "h-[320px] w-full rounded-2xl z-0" : "h-[460px] w-full rounded-2xl z-0"}>
        <MapContainer
          center={[35.35, -5.45]}
          zoom={9}
          minZoom={8}
          maxZoom={17}
          className="h-full w-full rounded-2xl z-0"
          zoomControl={true}
        >
          <TileLayer
            key={useOsmFallback ? "fallback" : "primary"}
            attribution={
              !useOsmFallback && STADIA_TILES
                ? '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
            }
            url={useOsmFallback ? FALLBACK_TILES : PRIMARY_TILES}
            eventHandlers={{
              tileerror: () => {
                if (!useOsmFallback) setUseOsmFallback(true);
              },
            }}
          />

          <MapController onZoomChange={setZoom} flyTarget={flyTarget} compact={compact} />

          {/* Zoom 8-9: Regional Macro View — 8 TTA Provinces */}
          {zoomLayer.mode === "macro" &&
            provinces.map((prov) => {
              const radius = Math.max(12, Math.min(28, Math.sqrt(prov.population_total / 2400)));
              const color = RISK_COLOR[prov.desert_risk] ?? "#1E5B84";
              return (
                <CircleMarker
                  key={prov.id}
                  center={[prov.center_lat, prov.center_lng]}
                  radius={radius}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: 0.28,
                    weight: 2,
                  }}
                >
                  <Tooltip direction="top" offset={[0, -6]} opacity={0.95}>
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">{prov.province}</p>
                      <p>Pop. RGPH 2024 : {prov.population_total.toLocaleString("fr-FR")}</p>
                      <p>
                        Score RAI : <strong>{prov.rai_score}%</strong> · Accès :{" "}
                        <strong>{prov.avg_road_access_min} min</strong>
                      </p>
                    </div>
                  </Tooltip>
                  <Popup>
                    <div className="min-w-[200px] space-y-1.5 text-xs">
                      <p className="text-sm font-bold text-[#1E5B84]">{prov.province}</p>
                      <p>
                        Population RGPH 2024 :{" "}
                        <strong>{prov.population_total.toLocaleString("fr-FR")}</strong>
                      </p>
                      <p>
                        Part rurale : <strong>{prov.rural_share_pct.toFixed(1)}%</strong> · RAI :{" "}
                        <strong>{prov.rai_score}%</strong>
                      </p>
                      <p>
                        Temps d'accès moyen : <strong>{prov.avg_road_access_min} min</strong>
                      </p>
                      <p>
                        Risque désert médical : <strong>{prov.desert_risk}</strong> ({prov.facilities_count}{" "}
                        structures)
                      </p>
                      <button
                        type="button"
                        onClick={() => triggerFly(prov.center_lat, prov.center_lng, 11)}
                        className="mt-1 w-full rounded-lg bg-[#1E5B84] px-2.5 py-1 text-center text-[11px] font-semibold text-white hover:bg-[#154261]"
                      >
                        Zoomer sur les hôpitaux (Z11)
                      </button>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}

          {/* Origin Marker */}
          <Marker position={[origin.lat, origin.lng]} icon={createOriginIcon()}>
            <Tooltip direction="bottom" offset={[0, 8]}>
              <span className="text-xs font-semibold">Départ : {origin.label}</span>
            </Tooltip>
          </Marker>

          {/* Blocked route (dashed terracotta) when rerouted */}
          {routing?.rerouted && routing.blocked_route_points.length >= 2 && (
            <Polyline
              positions={routing.blocked_route_points}
              pathOptions={{
                color: "#E07A5F",
                weight: 3,
                dashArray: "7 7",
                opacity: 0.85,
              }}
            >
              {blocked && (
                <Tooltip sticky>
                  <span className="text-xs font-semibold text-red-700">
                    Évité : {blocked.name} ({routing.service_name} {blocked.service_status})
                  </span>
                </Tooltip>
              )}
            </Polyline>
          )}

          {/* Recommended active route polyline (animated Waze flow) */}
          {routing && routing.route_points.length >= 2 && rec && (
            <Polyline
              positions={routing.route_points}
              pathOptions={{
                color: routing.rerouted ? "#15803D" : "#0F5C5C",
                weight: 4.5,
                dashArray: "10 8",
                opacity: 0.95,
                className: "route-flow-line",
              }}
            >
              <Tooltip sticky>
                <span className="text-xs font-semibold text-slate-900">
                  {routing.service_name} disponible → {rec.name} ({rec.travel_time_min} min ·{" "}
                  {rec.road_distance_km} km)
                </span>
              </Tooltip>
            </Polyline>
          )}

          {/* Facilities Markers: Hospitals as full SVG pins; Primary care as crisp compact dots at Z10-11, full pins at Z12+ */}
          {visibleFacilities.map((est) => {
            const status = getFacilityStatus(est);
            const estAlerts = alertsByEst.get(est.id) ?? [];
            const isRec = rec?.id === est.id;
            const isSelected = selectedFacilityId === est.id;
            const dist = haversineRoadEstimate(origin.lat, origin.lng, est.latitude, est.longitude);
            const isCompactDot =
              zoomLayer.mode === "provincial" &&
              !HOSPITAL_TIERS.has(est.tier) &&
              !isRec &&
              !isSelected;

            if (isCompactDot) {
              const dotColor = STATUS_COLOR[status] ?? "#0F5C5C";
              return (
                <CircleMarker
                  key={est.id}
                  center={[est.latitude, est.longitude]}
                  radius={4.5}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 1.5,
                    fillColor: dotColor,
                    fillOpacity: 0.9,
                  }}
                  eventHandlers={{
                    click: () => onSelectFacility(est.id),
                  }}
                >
                  <Tooltip direction="top" offset={[0, -4]}>
                    <div className="text-xs">
                      <p className="font-bold text-[#1C1917]">{est.name}</p>
                      <p className="text-[#57534E]">
                        {est.tier} • {status} • ~{dist.min} min ({dist.km} km)
                      </p>
                    </div>
                  </Tooltip>
                </CircleMarker>
              );
            }

            return (
              <Marker
                key={est.id}
                position={[est.latitude, est.longitude]}
                icon={createFacilityIcon(est.tier, status, estAlerts.length > 0, isSelected, isRec)}
                eventHandlers={{
                  click: () => onSelectFacility(est.id),
                }}
              >
                <Tooltip direction="top" offset={[0, -10]}>
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">{est.name}</p>
                    <p className="text-slate-600">
                      {est.tier} · {status} · ~{dist.min} min ({dist.km} km)
                    </p>
                  </div>
                </Tooltip>
                <Popup>
                  <div className="min-w-[220px] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[#EAF2F8] px-1.5 py-0.5 text-[10px] font-bold text-[#1E5B84]">
                        {est.tier}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: STATUS_COLOR[status] }}
                      >
                        {status}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{est.name}</p>
                    <p className="text-slate-600">
                      Trajet estimé : <strong>{dist.min} min</strong> ({dist.km} km)
                    </p>

                    {estAlerts.length > 0 && (
                      <div className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-[11px] text-red-800">
                        <strong>Alerte :</strong> {estAlerts[0].title}
                      </div>
                    )}

                    {zoomLayer.mode === "local" && (
                      <div className="space-y-1 border-t border-slate-100 pt-1.5 text-[11px] text-slate-600">
                        <p>Adresse : {est.address}</p>
                        <p>Tél. : {est.phone}</p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {est.services.map((s) => (
                            <span
                              key={s.id}
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: STATUS_COLOR[s.status] }}
                            >
                              {s.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => (onOpenFacilityDetail ?? onSelectFacility)(est.id)}
                        className="flex-1 rounded-lg bg-[#0F5C5C] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#0B4747]"
                      >
                        Voir fiche complète
                      </button>
                      {zoom < 12 && (
                        <button
                          type="button"
                          onClick={() => triggerFly(est.latitude, est.longitude, 13)}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Détail Z13
                        </button>
                      )}
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
      </div>

      {/* Bottom Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" /> Disponible
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> Perturbé
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /> Indisponible / Panne
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1E5B84]" /> Votre départ
          </span>
        </div>
        <span className="text-[10px] text-slate-500">
          {!useOsmFallback && STADIA_TILES ? "Stadia Maps" : "CartoDB Positron"} · Zoom 8-9 Provinces · 10-11 Hôpitaux · 12+ Soins primaires
        </span>
      </div>
    </div>
  );
}
