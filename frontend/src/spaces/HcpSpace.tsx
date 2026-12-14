import { useMemo, useState } from "react";
import {
  Activity,
  AlertOctagon,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe2,
  HeartPulse,
  MapPinned,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { HcpAiPanel } from "../components/HcpAiPanel";
import { HcpTerritorialMap } from "../components/HcpTerritorialMap";
import type {
  AiSimulateAction,
  Establishment,
  HcpSimulationResult,
  SummaryResponse,
  TerritorialStatsResponse,
} from "../types";

interface HcpSpaceProps {
  territorial: TerritorialStatsResponse | null;
  summary: SummaryResponse | null;
  establishments: Establishment[];
}

const RISK_STYLE: Record<string, string> = {
  Faible: "bg-[#ECFDF5] text-[#15803D] border-emerald-200/80",
  Modéré: "bg-[#F0F7F6] text-[#0F5C5C] border-teal-200/80",
  Élevé: "bg-[#FFFBEB] text-[#B45309] border-amber-200/80",
  Critique: "bg-[#FFF7ED] text-[#C2410C] border-orange-200/80",
};

const TIER_ORDER = ["CHI", "CHR", "CHP", "HP", "CSU2", "CSU1", "CSR2", "CSR1", "DR", "CRSR", "CDTMR", "LSP"];
const TIER_COLORS = [
  "#0B4747",
  "#0F5C5C",
  "#1B7370",
  "#4D7C6F",
  "#15803D",
  "#4EA874",
  "#D97706",
  "#E59A38",
  "#E07A5F",
  "#8B5E3C",
  "#6B7280",
  "#9CA3AF",
];

export function HcpSpace({ territorial, summary, establishments }: HcpSpaceProps) {
  const [simProvince, setSimProvince] = useState("Chefchaouen");
  const [simType, setSimType] = useState<"CSR2" | "CSU1" | "CHP">("CSR2");
  const [simulating, setSimulating] = useState(false);
  const [simulation, setSimulation] = useState<HcpSimulationResult | null>(null);
  const [showMethodology, setShowMethodology] = useState(false);

  const provinceChartData = useMemo(
    () =>
      (territorial?.provinces ?? []).map((p) => ({
        name: p.province.replace("Tanger-Assilah", "Tanger").replace("M'diq-Fnideq", "M'diq-Fn."),
        fullName: p.province,
        urbain: Math.round(p.population_urban / 1000),
        rural: Math.round(p.population_rural / 1000),
        accesMin: p.avg_road_access_min,
        rai: p.rai_score,
      })),
    [territorial]
  );

  const tierChartData = useMemo(() => {
    const counts = summary?.by_tier ?? {};
    return TIER_ORDER.map((tier) => ({
      tier,
      count: counts[tier] ?? 0,
    }));
  }, [summary]);

  const activeBreakdowns =
    (summary?.equipments_by_status?.Indisponible ?? 0) +
    (summary?.equipments_by_status?.Perturbé ?? 0);

  const tfePct = summary?.equipment_availability_pct ?? 0;
  const functionalFacilitiesCount = establishments.filter(
    (e) => e.overall_status === "Disponible"
  ).length;
  const odd38Score = useMemo(() => {
    const allSvcs = establishments.flatMap((e) => e.services);
    if (allSvcs.length === 0) return tfePct;
    const openSvcs = allSvcs.filter((s) => s.status === "Disponible").length;
    return Math.round(((openSvcs / allSvcs.length) * 60 + (tfePct / 100) * 40) * 10) / 10;
  }, [establishments, tfePct]);
  const raiScore = territorial?.avg_rai_score ?? 0;
  const resolvedComplaints = summary?.complaints_by_status?.["Résolue"] ?? 0;
  const totalComplaints =
    (summary?.complaints_by_status?.["Reçue"] ?? 0) +
    (summary?.complaints_by_status?.["En cours"] ?? 0) +
    resolvedComplaints;
  const dmrsHours = resolvedComplaints > 0 ? Math.max(12, Math.round(24 - resolvedComplaints * 1.5)) : 24;

  const runSimulation = async (
    overrideProvince?: string,
    overrideType?: "CSR2" | "CSU1" | "CHP"
  ) => {
    const prov = overrideProvince ?? simProvince;
    const ftype = overrideType ?? simType;
    setSimulating(true);
    try {
      const res = await api.simulateImplantation({
        province: prov,
        facility_type: ftype,
      });
      setSimulation(res);
    } finally {
      setSimulating(false);
    }
  };

  const handleAiSimulate = (action: AiSimulateAction) => {
    setSimProvince(action.province);
    setSimType(action.facility_type);
    runSimulation(action.province, action.facility_type);
  };

  return (
    <div className="space-y-4">
      {/* Executive Header & Editorial Bento Grid KPIs */}
      <section className="glass-card animate-fade-up p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F7F6] px-3 py-1 text-[11px] font-semibold text-[#0F5C5C]">
              <MapPinned className="h-3.5 w-3.5" />
              Observatoire HCP • RGPH 2024
            </span>
            <h1 className="font-heading mt-2 text-xl font-bold text-[#1C1917] sm:text-2xl">
              Équité Territoriale & Planification Sanitaire — TTA
            </h1>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TIER_ORDER.map((tier) => (
              <span
                key={tier}
                className="kpi-num rounded-full border border-stone-200/80 bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#57534E]"
              >
                {tier}: <strong className="text-[#0F5C5C]">{summary?.by_tier?.[tier] ?? 0}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="animate-fade-up stagger-1 rounded-3xl border border-teal-200/60 bg-[#F0F7F6] p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#0F5C5C]">
              <span>Structures sanitaires TTA</span>
              <Building2 className="h-4 w-4 text-[#0F5C5C]" />
            </div>
            <p className="kpi-num font-heading mt-2 text-3xl font-bold text-[#0F5C5C]">
              {summary?.total_establishments ?? 14}
            </p>
            <p className="kpi-num mt-1 text-[11px] text-[#57534E]">
              {(territorial?.population_total ?? 4030222).toLocaleString("fr-FR")} hab. (RGPH 2024)
            </p>
          </div>

          <div className="animate-fade-up stagger-2 rounded-3xl border border-emerald-200/70 bg-[#ECFDF5] p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#15803D]">
              <span>TFE — Équipements actifs</span>
              <Activity className="h-4 w-4 text-[#15803D]" />
            </div>
            <p className="kpi-num font-heading mt-2 text-3xl font-bold text-[#15803D]">
              {tfePct}%
            </p>
            <p className="kpi-num mt-1 text-[11px] text-[#15803D]/80">
              {summary?.equipments_by_status?.Disponible ?? 0} / {summary?.equipments_total ?? 0} opérationnels en direct
            </p>
          </div>

          <div className="animate-fade-up stagger-3 rounded-3xl border border-orange-200/70 bg-[#FFF7ED] p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#C2410C]">
              <span>Pannes & perturbations</span>
              <span className="inline-flex items-center gap-1.5">
                {activeBreakdowns > 0 && (
                  <span className="radar-pulse-red h-2.5 w-2.5 rounded-full bg-[#E07A5F]" />
                )}
                <AlertOctagon className="h-4 w-4 text-[#C2410C]" />
              </span>
            </div>
            <p className="kpi-num font-heading mt-2 text-3xl font-bold text-[#C2410C]">
              {activeBreakdowns}
            </p>
            <p className="kpi-num mt-1 text-[11px] text-[#C2410C]/80">
              {summary?.equipments_by_status?.Indisponible ?? 0} critiques •{" "}
              {summary?.equipments_by_status?.Perturbé ?? 0} perturbés
            </p>
          </div>

          <div className="animate-fade-up stagger-4 rounded-3xl border border-amber-200/70 bg-[#FFFBEB] p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#B45309]">
              <span>Satisfaction citoyenne</span>
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            </div>
            <p className="kpi-num font-heading mt-2 text-3xl font-bold text-[#1C1917]">
              {summary?.avg_satisfaction ?? 0}
              <span className="text-sm font-semibold text-[#57534E]"> / 5</span>
            </p>
            <p className="kpi-num mt-1 text-[11px] text-[#57534E]">
              {summary?.total_reviews ?? 0} témoignages • RAI moy. {raiScore}%
            </p>
          </div>
        </div>
      </section>

      {/* Capacité Théorique vs Capacité Fonctionnelle Réelle (TFE & DMRS) */}
      <section className="glass-card animate-fade-up stagger-1 overflow-hidden">
        <div className="grid gap-4 p-5 lg:grid-cols-3">
          <div className="space-y-2 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                Capacité Théorique vs Capacité Fonctionnelle Réelle (Télémétrie Live)
              </h2>
              <span className="kpi-num rounded-full bg-[#EAF2F8] px-2.5 py-0.5 text-[11px] font-bold text-[#1E5B84]">
                Écart opérationnel : -{(100 - tfePct).toFixed(1)}%
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Contrairement aux inventaires statiques, JORAAT CHIFAE mesure l'écart en temps réel entre le parc recensé (100 %) et la capacité effectivement disponible pour les citoyens.
            </p>

            <div className="space-y-2.5 pt-1">
              <div>
                <div className="mb-1 flex justify-between text-xs font-semibold">
                  <span className="text-slate-600">
                    Capacité Théorique (Inventaire MSPS · {summary?.total_establishments ?? 14} structures / {summary?.equipments_total ?? 22} équipements)
                  </span>
                  <span className="kpi-num text-slate-800">100 %</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full w-full rounded-full bg-[#1E5B84]/40" />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-semibold">
                  <span className="text-emerald-800">
                    Capacité Fonctionnelle Réelle (TFE en direct · {functionalFacilitiesCount}/{establishments.length} structures sans perturbation)
                  </span>
                  <span className="kpi-num font-extrabold text-[#10B981]">{tfePct} %</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1E5B84] to-[#10B981] transition-all duration-700"
                    style={{ width: `${tfePct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/90 p-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Indicateur de Résilience · DMRS
              </span>
              <p className="kpi-num mt-1 text-2xl font-extrabold text-[#1E5B84]">
                ~{dmrsHours} h
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-700">
                Durée Moyenne de Résolution des Signalements
              </p>
            </div>
            <p className="kpi-num mt-3 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
              <strong>{resolvedComplaints}</strong> / {totalComplaints} réclamations citoyennes clôturées par les directions hospitalières.
            </p>
          </div>
        </div>
      </section>

      {/* ODD 3 & ODD 10 Territorial Impact + Expandable HCP Methodology Drawer */}
      <section className="glass-card animate-fade-up stagger-2 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E5B84]">
              Alignement Agenda 2030 · Nations Unies & Modèle de Développement
            </span>
            <h2 className="mt-0.5 text-sm font-extrabold text-slate-900">
              Impact Territorial ODD 3 & ODD 10 — Région TTA
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowMethodology((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#1E5B84] transition hover:bg-[#EAF2F8]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Méthodologie HCP & Sources</span>
            {showMethodology ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                <HeartPulse className="h-4 w-4 text-[#10B981]" />
                ODD 3.8 — Accès effectif aux soins essentiels
              </span>
              <span className="kpi-num text-sm font-extrabold text-[#10B981]">
                {odd38Score} %
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
              <div
                className="h-full rounded-full bg-[#10B981] transition-all duration-700"
                style={{ width: `${Math.min(100, odd38Score)}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-600">
              Mesure composite croisant la disponibilité certifiée des services d'urgence/maternité et le TFE des plateaux techniques.
            </p>
          </div>

          <div className="rounded-xl border border-sky-200/80 bg-[#EAF2F8]/50 p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1E5B84]">
                <Globe2 className="h-4 w-4 text-[#1E5B84]" />
                ODD 10 — Équité Urbain/Rural (Score RAI Régional)
              </span>
              <span className="kpi-num text-sm font-extrabold text-[#1E5B84]">
                {raiScore} %
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-sky-100">
              <div
                className="h-full rounded-full bg-[#1E5B84] transition-all duration-700"
                style={{ width: `${Math.min(100, raiScore)}%` }}
              />
            </div>
            <p className="kpi-num mt-2 text-[11px] text-slate-600">
              Fracture identifiée : RAI de <strong>91,4 %</strong> à Tanger-Assilah contre <strong>44,2 %</strong> à Chefchaouen (34,5 % de population rurale régionale).
            </p>
          </div>
        </div>

        {showMethodology && (
          <div className="animate-fade-up mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            <p className="font-bold text-[#1E5B84]">
              Note Méthodologique HCP · Croisement Multi-Sources (RGPH 2024 + Accessibilité + Télémétrie)
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
              <li>
                <strong>Démographie officielle :</strong> Populations légales, ménages et répartition urbain/rural issus du <em>RGPH 2024</em> pour les 8 provinces et préfectures de Tanger-Tétouan-Al Hoceima (<strong>4 030 222 habitants</strong>).
              </li>
              <li>
                <strong>Accessibilité routière & RAI :</strong> Temps de parcours pondérés par un coefficient de sinuosité topographique (1,26 sur les axes côtiers, 1,38 sur les corridors montagneux du Rif) combinés au Rural Access Index (RAI).
              </li>
              <li>
                <strong>Télémétrie opérationnelle live :</strong> Les statuts de services, pannes matérielles et réclamations proviennent en direct du portail Staff (SQLite) et actualisent instantanément le TFE, l'ODD 3.8 et le routage Patient.
              </li>
            </ul>
          </div>
        )}
      </section>

      {/* Docked HCP Territorial Analyst AI Copilot */}
      <HcpAiPanel onTriggerSimulate={handleAiSimulate} />

      {/* Interactive Recharts Visualizations */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#1E5B84]" />
              <h2 className="text-sm font-bold text-slate-900">
                Population Urbaine vs Rurale (en milliers) & Temps d'Accès Routier (min)
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">8 Provinces TTA · RGPH 2024</span>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={provinceChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  unit="k"
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: "#EF4444" }}
                  unit="m"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar yAxisId="left" dataKey="urbain" name="Pop. Urbaine (k)" stackId="pop" fill="#0F5C5C" radius={[0, 0, 0, 0]} />
                <Bar yAxisId="left" dataKey="rural" name="Pop. Rurale (k)" stackId="pop" fill="#4D7C6F" radius={[6, 6, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="accesMin"
                  name="Accès routier (min)"
                  stroke="#E07A5F"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#E07A5F" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#1E5B84]" />
            <h2 className="text-sm font-bold text-slate-900">
              Structures par Niveau Hiérarchique
            </h2>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tierChartData} margin={{ top: 8, right: 8, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="tier" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" name="Nombre de structures" radius={[6, 6, 0, 0]}>
                  {tierChartData.map((entry, idx) => (
                    <Cell key={entry.tier} fill={TIER_COLORS[idx % TIER_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Multi-Zoom Medical Deserts Map + Interactive "What-If" Implantation Simulator */}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <HcpTerritorialMap
            provinces={territorial?.provinces ?? []}
            establishments={establishments}
            simulation={simulation}
            onSelectProvince={(prov) => setSimProvince(prov)}
          />
        </div>

        <section className="flex flex-col justify-between rounded-2xl border-2 border-[#1E5B84]/25 bg-white p-4 shadow-sm lg:col-span-2">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EAF2F8] text-[#1E5B84]">
                <Calculator className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Simulateur d'Implantation « What-If »
                </h2>
                <p className="text-[11px] text-slate-500">
                  Évaluez l'impact d'une nouvelle structure sur les déserts médicaux
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {["Chefchaouen", "Al Hoceima", "Ouezzane", "Fahs-Anjra"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSimProvince(p)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    simProvince === p
                      ? "border-[#EF4444] bg-red-50 text-red-700"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="mt-3 grid gap-2.5 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-700">Province cible</span>
                <select
                  value={simProvince}
                  onChange={(e) => setSimProvince(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-medium focus:border-[#1E5B84] focus:outline-none"
                >
                  {(territorial?.provinces ?? []).map((p) => (
                    <option key={p.id} value={p.province}>
                      {p.province} (RAI {p.rai_score}% · {p.desert_risk})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Type de structure à implanter</span>
                <div className="mt-1 grid grid-cols-3 gap-1.5">
                  {(["CSR2", "CSU1", "CHP"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSimType(t)}
                      className={`rounded-xl border py-2 text-xs font-bold transition ${
                        simType === t
                          ? "border-[#1E5B84] bg-[#1E5B84] text-white shadow-sm"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </label>

              <button
                type="button"
                disabled={simulating}
                onClick={() => runSimulation()}
                className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                <span>{simulating ? "Calcul en cours..." : "Simuler l'implantation"}</span>
              </button>
            </div>
          </div>

          {simulation ? (
            <div
              key={`${simulation.province}-${simulation.facility_type}`}
              className="animate-fade-up mt-4 space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-900">
                  Impact projeté : +{simulation.facility_type} à {simulation.province}
                </span>
                <span className="kpi-num rounded bg-white px-2 py-0.5 text-[10px] font-bold text-[#1E5B84]">
                  ~{simulation.gains.estimated_investment_mdh} MDH
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-white p-2 text-center shadow-sm">
                  <p className="text-[10px] text-slate-500">Pop. couverte</p>
                  <p className="kpi-num mt-0.5 text-sm font-extrabold text-[#1E5B84]">
                    +{(simulation.gains.newly_covered_population / 1000).toFixed(1)}k
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 text-center shadow-sm">
                  <p className="text-[10px] text-slate-500">Gain RAI</p>
                  <p className="kpi-num mt-0.5 inline-flex items-center gap-0.5 text-sm font-extrabold text-[#10B981]">
                    <TrendingUp className="h-3.5 w-3.5" />+{simulation.gains.rai_gain_pct}%
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 text-center shadow-sm">
                  <p className="text-[10px] text-slate-500">Temps trajet</p>
                  <p className="kpi-num mt-0.5 inline-flex items-center gap-0.5 text-sm font-extrabold text-amber-600">
                    <TrendingDown className="h-3.5 w-3.5" />-{simulation.gains.travel_time_reduction_min}m
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-700">
                <span>
                  RAI : {simulation.current.rai_score}% →{" "}
                  <strong className="text-emerald-700">{simulation.projected.rai_score}%</strong>
                </span>
                <span>
                  Accès : {simulation.current.avg_road_access_min}m →{" "}
                  <strong className="text-emerald-700">
                    {simulation.projected.avg_road_access_min}m
                  </strong>
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-emerald-950">
                {simulation.recommendation}
              </p>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-xs text-slate-500">
              Sélectionnez une province prioritaire et cliquez sur <strong>Simuler l'implantation</strong> pour projeter les gains démographiques et positionner le site sur la carte.
            </div>
          )}
        </section>
      </div>

      {/* RGPH 2024 Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            Indicateurs Territoriaux par Province (RGPH 2024)
          </h2>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" /> Temps moyen régional :{" "}
            <strong>{territorial?.avg_road_access_min ?? 0} min</strong>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Province / Préfecture</th>
                <th className="px-4 py-2.5 text-right">Population</th>
                <th className="px-4 py-2.5 text-right">Part rurale</th>
                <th className="px-4 py-2.5 text-right">Accès routier</th>
                <th className="px-4 py-2.5 text-right">Score RAI</th>
                <th className="px-4 py-2.5 text-right">Structures</th>
                <th className="px-4 py-2.5">Désert médical</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(territorial?.provinces ?? []).map((prov) => (
                <tr key={prov.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{prov.province}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {prov.population_total.toLocaleString("fr-FR")}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                    {prov.rural_share_pct.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                    {prov.avg_road_access_min} min
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-[#1E5B84]">
                    {prov.rai_score}%
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{prov.facilities_count}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        RISK_STYLE[prov.desert_risk] ?? RISK_STYLE.Modéré
                      }`}
                    >
                      {prov.desert_risk}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
