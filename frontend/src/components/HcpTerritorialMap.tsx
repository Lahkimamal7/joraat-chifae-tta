import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Layers } from "lucide-react";
import type {
  AvailabilityStatus,
  Establishment,
  HcpSimulationResult,
  TerritorialStat,
} from "../types";

interface HcpTerritorialMapProps {
  provinces: TerritorialStat[];
  establishments: Establishment[];
  simulation: HcpSimulationResult | null;
  onSelectProvince?: (province: string) => void;
}

const HOSPITAL_TIERS = new Set(["CHI", "CHR", "CHP", "HP"]);
const URBAN_TIERS = new Set(["CSU1", "CSU2", "CRSR", "CDTMR", "LSP"]);
const RURAL_TIERS = new Set(["CSR1", "CSR2", "DR"]);

type CategoryFilter = "all" | "hospitals" | "urban" | "rural";

const RISK_COLOR: Record<TerritorialStat["desert_risk"], string> = {
  Faible: "#15803D",
  Modéré: "#0F5C5C",
  Élevé: "#D97706",
  Critique: "#E07A5F",
};

const STATUS_COLOR: Record<AvailabilityStatus, string> = {
  Disponible: "#15803D",
  Perturbé: "#D97706",
  Indisponible: "#E07A5F",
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

function createFacilityIcon(tier: string, status: AvailabilityStatus) {
  const color = STATUS_COLOR[status] ?? "#1E5B84";
  const pulse =
    status === "Indisponible"
      ? "radar-pulse-red"
      : status === "Perturbé"
      ? "radar-pulse-amber"
      : "";
  return L.divIcon({
    className: "hcp-facility-marker",
    html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div class="${pulse}" style="display:flex;align-items:center;gap:4px;padding:3px 7px;height:24px;border-radius:9999px;background:${color};color:#fff;font-size:10px;font-weight:800;border:2px solid #fff;box-shadow:0 3px 8px rgba(15,23,42,0.3);white-space:nowrap;">
        <svg width="9" height="9" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>
        <span>${tier}</span>
      </div>
      <div style="width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid ${color};margin-top:-1px;"></div>
    </div>`,
    iconSize: [48, 30],
    iconAnchor: [24, 30],
  });
}

function createSimulatedIcon(facilityType: string) {
  return L.divIcon({
    className: "hcp-simulated-marker",
    html: `<div style="display:flex;align-items:center;justify-content:center;padding:3px 9px;height:26px;border-radius:9999px;background:#1E5B84;color:#fff;font-size:11px;font-weight:800;border:2px solid #10B981;box-shadow:0 0 0 6px rgba(16,185,129,0.35);white-space:nowrap;">+ ${facilityType} SIMULÉ</div>`,
    iconSize: [110, 26],
    iconAnchor: [55, 13],
  });
}

function MapController({
  onZoomChange,
  flyTarget,
}: {
  onZoomChange: (zoom: number) => void;
  flyTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
}) {
  const map = useMap();
  useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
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
  }, [map]);
  useEffect(() => {
    if (!flyTarget) return;
    map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom, { duration: 0.7 });
  }, [flyTarget, map]);
  return null;
}

export function HcpTerritorialMap({
  provinces,
  establishments,
  simulation,
  onSelectProvince,
}: HcpTerritorialMapProps) {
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
    if (!simulation) return;
    setFlyTarget({
      lat: simulation.simulated_location.latitude,
      lng: simulation.simulated_location.longitude,
      zoom: 10,
      nonce: Date.now(),
    });
  }, [simulation]);

  const zoomLayer = useMemo(() => {
    if (zoom <= 9) return { mode: "macro" as const, label: "Déserts Médicaux & RAI (8 Provinces)" };
    if (zoom <= 11) return { mode: "provincial" as const, label: "Maillage Hospitalier (CHR/CHP/HP)" };
    return { mode: "local" as const, label: "Couverture Locale (CSU/CSR/DR)" };
  }, [zoom]);

  const visibleFacilities = useMemo(() => {
    if (zoomLayer.mode === "macro" && categoryFilter === "all") return [];
    if (categoryFilter === "hospitals") return establishments.filter((e) => HOSPITAL_TIERS.has(e.tier));
    if (categoryFilter === "urban") return establishments.filter((e) => URBAN_TIERS.has(e.tier));
    if (categoryFilter === "rural") return establishments.filter((e) => RURAL_TIERS.has(e.tier));
    return establishments;
  }, [establishments, zoomLayer.mode, categoryFilter]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-[0_8px_30px_rgba(28,25,23,0.04)]">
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
                  setFlyTarget({ lat: 35.25, lng: -5.2, zoom: 10, nonce: Date.now() });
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
          {visibleFacilities.length} ESS affichés
        </span>
      </div>

      <div className="relative">
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-[400] flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#1E5B84] px-3 py-1 text-[11px] font-semibold text-white shadow-md">
          <Layers className="h-3.5 w-3.5" />
          <span>
            Zoom {zoom} · {zoomLayer.label}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 p-1 text-[11px] font-semibold text-slate-700 shadow-md">
          <button
            type="button"
            onClick={() => setFlyTarget({ lat: 35.25, lng: -5.2, zoom: 9, nonce: Date.now() })}
            className={`rounded-full px-2 py-0.5 ${zoom <= 9 ? "bg-[#1E5B84] text-white" : "hover:bg-slate-100"}`}
          >
            Z9 Déserts
          </button>
          <button
            type="button"
            onClick={() => setFlyTarget({ lat: 35.17, lng: -5.27, zoom: 11, nonce: Date.now() })}
            className={`rounded-full px-2 py-0.5 ${
              zoom >= 10 && zoom <= 11 ? "bg-[#1E5B84] text-white" : "hover:bg-slate-100"
            }`}
          >
            Z11 Hôpitaux
          </button>
          <button
            type="button"
            onClick={() => setFlyTarget({ lat: 35.17, lng: -5.27, zoom: 12, nonce: Date.now() })}
            className={`rounded-full px-2 py-0.5 ${zoom >= 12 ? "bg-[#1E5B84] text-white" : "hover:bg-slate-100"}`}
          >
            Z12+ Local
          </button>
        </div>
      </div>

      <div className="h-[460px] w-full rounded-2xl z-0">
        <MapContainer
          center={[35.25, -5.2]}
          zoom={9}
          minZoom={8}
          maxZoom={16}
          className="h-full w-full rounded-2xl z-0"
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
          <MapController onZoomChange={setZoom} flyTarget={flyTarget} />

          {provinces.map((prov) => {
            const color = RISK_COLOR[prov.desert_risk] ?? "#1E5B84";
            const isDesert = prov.desert_risk === "Critique" || prov.desert_risk === "Élevé";
            const radius = isDesert ? 24 : 16;
            return (
              <CircleMarker
                key={prov.id}
                center={[prov.center_lat, prov.center_lng]}
                radius={zoom <= 9 ? radius : 12}
                pathOptions={{
                  color,
                  fillColor: color,
                  fillOpacity: zoom <= 9 ? (isDesert ? 0.36 : 0.22) : 0.14,
                  weight: isDesert ? 2.5 : 1.5,
                }}
                eventHandlers={{
                  click: () => onSelectProvince?.(prov.province),
                }}
              >
                <Tooltip direction="top" offset={[0, -6]}>
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">
                      {prov.province} ({prov.desert_risk})
                    </p>
                    <p>
                      RAI : <strong>{prov.rai_score}%</strong> · Accès :{" "}
                      <strong>{prov.avg_road_access_min} min</strong>
                    </p>
                    <p>
                      Rural : {prov.rural_share_pct.toFixed(1)}% · Pop :{" "}
                      {prov.population_total.toLocaleString("fr-FR")}
                    </p>
                  </div>
                </Tooltip>
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-[#1E5B84]">{prov.province}</p>
                    <p>Risque désert médical : <strong>{prov.desert_risk}</strong></p>
                    <p>Indice RAI : <strong>{prov.rai_score}%</strong></p>
                    <p>Temps d'accès moyen : <strong>{prov.avg_road_access_min} min</strong></p>
                    <p>Population rurale : <strong>{prov.population_rural.toLocaleString("fr-FR")}</strong></p>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {visibleFacilities.map((est) => {
            const isCompactDot = zoom < 12 && !HOSPITAL_TIERS.has(est.tier);
            if (isCompactDot) {
              const color = STATUS_COLOR[est.overall_status] ?? "#0F5C5C";
              return (
                <CircleMarker
                  key={est.id}
                  center={[est.latitude, est.longitude]}
                  radius={4}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 1.2,
                    fillColor: color,
                    fillOpacity: 0.88,
                  }}
                >
                  <Tooltip direction="top" offset={[0, -4]}>
                    <span className="text-xs font-semibold">
                      {est.name} ({est.overall_status})
                    </span>
                  </Tooltip>
                </CircleMarker>
              );
            }
            return (
              <Marker
                key={est.id}
                position={[est.latitude, est.longitude]}
                icon={createFacilityIcon(est.tier, est.overall_status)}
              >
                <Tooltip direction="top" offset={[0, -8]}>
                  <span className="text-xs font-semibold">
                    {est.name} ({est.overall_status})
                  </span>
                </Tooltip>
              </Marker>
            );
          })}

          {simulation && (
            <>
              <Circle
                center={[
                  simulation.simulated_location.latitude,
                  simulation.simulated_location.longitude,
                ]}
                radius={simulation.facility_type === "CHP" ? 22000 : 12000}
                pathOptions={{
                  color: "#10B981",
                  fillColor: "#10B981",
                  fillOpacity: 0.18,
                  dashArray: "6 6",
                  weight: 2,
                }}
              />
              <Marker
                position={[
                  simulation.simulated_location.latitude,
                  simulation.simulated_location.longitude,
                ]}
                icon={createSimulatedIcon(simulation.facility_type)}
              >
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-[#1E5B84]">
                      Implantation simulée : {simulation.facility_type} ({simulation.province})
                    </p>
                    <p>
                      Nouvelle population couverte :{" "}
                      <strong>+{simulation.gains.newly_covered_population.toLocaleString("fr-FR")} hab.</strong>
                    </p>
                    <p>
                      Gain RAI : <strong>+{simulation.gains.rai_gain_pct}%</strong> · Temps :{" "}
                      <strong>-{simulation.gains.travel_time_reduction_min} min</strong>
                    </p>
                  </div>
                </Popup>
              </Marker>
            </>
          )}
        </MapContainer>
      </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /> Désert Critique (Chefchaouen, Al Hoceima, Ouezzane)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> Risque Élevé (Fahs-Anjra)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" /> Couverture satisfaisante
          </span>
        </div>
        <span className="text-[10px] text-slate-500">Cliquez une province pour la cibler dans le simulateur</span>
      </div>
    </div>
  );
}
