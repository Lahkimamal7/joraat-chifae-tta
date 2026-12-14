import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellPlus,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
  RefreshCw,
  Wrench,
  X,
} from "lucide-react";
import { api } from "../api";
import { StatusBadge } from "../components/StatusBadge";
import type {
  AvailabilityStatus,
  Establishment,
  EstablishmentDetail,
  SummaryResponse,
} from "../types";

interface StaffSpaceProps {
  establishments: Establishment[];
  summary: SummaryResponse | null;
  onRefreshData: () => void;
}

const STATUS_OPTIONS: AvailabilityStatus[] = ["Disponible", "Perturbé", "Indisponible"];

const EQUIPMENT_TYPES = [
  "Scanner",
  "IRM",
  "Bloc",
  "Laboratoire",
  "Radiologie",
  "Monitoring",
] as const;

export function StaffSpace({ establishments, summary, onRefreshData }: StaffSpaceProps) {
  const [selectedEstId, setSelectedEstId] = useState<number>(establishments[0]?.id ?? 1);
  const [detail, setDetail] = useState<EstablishmentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [showBreakdownModal, setShowBreakdownModal] = useState(false);
  const [eqName, setEqName] = useState("");
  const [eqType, setEqType] = useState<(typeof EQUIPMENT_TYPES)[number]>("Scanner");
  const [eqReason, setEqReason] = useState("");
  const [eqRepairDate, setEqRepairDate] = useState("2026-12-16");

  const [alertSeverity, setAlertSeverity] = useState<"info" | "warning" | "critical">("warning");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");

  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});

  const staffLabel = detail ? `Agent Staff — ${detail.name}` : "Agent Staff";

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  };

  const loadDetail = useCallback(async (id: number) => {
    setLoading(true);
    try {
      const data = await api.getEstablishmentDetail(id);
      setDetail(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEstId) {
      loadDetail(selectedEstId);
    }
  }, [selectedEstId, loadDetail]);

  const handleServiceToggle = async (availId: number, nextStatus: AvailabilityStatus) => {
    if (!detail) return;
    setBusyKey(`svc-${availId}`);
    try {
      await api.updateServiceAvailability(availId, {
        status: nextStatus,
        updated_by: staffLabel,
      });
      await loadDetail(detail.id);
      onRefreshData();
      showToast(`Statut service mis à jour (${nextStatus}) et synchronisé avec Espace Patient & HCP.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleEquipmentToggle = async (eqId: number, nextStatus: AvailabilityStatus) => {
    if (!detail) return;
    setBusyKey(`eq-${eqId}`);
    try {
      await api.updateEquipmentStatus(eqId, {
        status: nextStatus,
        updated_by: staffLabel,
      });
      await loadDetail(detail.id);
      onRefreshData();
      showToast(`Équipement passé à « ${nextStatus} » — routage patient mis à jour en direct.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeclareBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBusyKey("breakdown-form");
    try {
      await api.declareEquipmentBreakdown(detail.id, {
        name: eqName,
        equipment_type: eqType,
        status: "Indisponible",
        breakdown_reason: eqReason,
        estimated_repair_date: eqRepairDate || undefined,
        updated_by: staffLabel,
      });
      setEqName("");
      setEqReason("");
      setShowBreakdownModal(false);
      await loadDetail(detail.id);
      onRefreshData();
      showToast("Panne équipement déclarée et synchronisée avec la carte Patient & HCP.");
    } finally {
      setBusyKey(null);
    }
  };

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBusyKey("alert-form");
    try {
      await api.publishAlert(detail.id, {
        severity: alertSeverity,
        title: alertTitle,
        message: alertMessage,
        published_by: staffLabel,
      });
      setAlertTitle("");
      setAlertMessage("");
      await loadDetail(detail.id);
      onRefreshData();
      showToast("Alerte patient publiée en temps réel.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAlert = async (alertId: number, isActive: boolean) => {
    if (!detail) return;
    setBusyKey(`alert-${alertId}`);
    try {
      await api.toggleAlert(alertId, isActive);
      await loadDetail(detail.id);
      onRefreshData();
      showToast(isActive ? "Alerte réactivée." : "Alerte archivée.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateComplaint = async (
    complaintId: number,
    status: "En cours" | "Résolue",
    existingNote: string | null
  ) => {
    if (!detail) return;
    setBusyKey(`comp-${complaintId}`);
    try {
      const note =
        noteDrafts[complaintId]?.trim() ||
        existingNote ||
        (status === "Résolue"
          ? "Incident traité et clôturé par l'équipe de l'établissement."
          : "Prise en charge en cours par le service concerné.");
      await api.updateComplaint(complaintId, {
        status,
        response_note: note,
        handled_by: staffLabel,
      });
      await loadDetail(detail.id);
      onRefreshData();
      showToast(`Réclamation marquée « ${status} ».`);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-card animate-fade-up p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F7F6] px-3 py-1 text-[11px] font-semibold text-[#0F5C5C]">
                <Lock className="h-3 w-3" />
                Espace Équipe Hospitalière
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-[#ECFDF5] px-3 py-1 text-[11px] font-semibold text-[#15803D]">
                <span className="h-2 w-2 animate-ping rounded-full bg-[#15803D]" />
                Synchronisé en direct avec Patient & HCP
              </span>
              {detail && <StatusBadge status={detail.overall_status} compact />}
            </div>
            <h1 className="font-heading mt-2 text-xl font-bold text-[#1C1917]">{staffLabel}</h1>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Pilotez sereinement l'état de vos services, équipements et retours patients en un clic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs">
              <span className="sr-only">Choisir l'établissement staff</span>
              <select
                value={selectedEstId}
                onChange={(e) => setSelectedEstId(Number(e.target.value))}
                className="rounded-full border border-stone-200 bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#1C1917] focus:border-[#0F5C5C] focus:bg-white focus:outline-none"
              >
                {establishments.map((est) => (
                  <option key={est.id} value={est.id}>
                    Équipe — {est.name} ({est.province})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setShowBreakdownModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#9A3412]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Déclarer une panne</span>
            </button>
          </div>
        </div>

        {toast && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#15803D]">
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
            <span>{toast}</span>
          </div>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-stone-200/70 bg-[#F0F7F6]/70 p-3.5">
            <p className="text-[11px] font-medium text-[#57534E]">Services suivis</p>
            <p className="kpi-num font-heading mt-1 text-2xl font-bold text-[#0F5C5C]">
              {detail?.services.length ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200/70 bg-[#ECFDF5]/80 p-3.5">
            <p className="text-[11px] font-medium text-[#15803D]">TFE Équipements (TTA)</p>
            <p className="kpi-num font-heading mt-1 text-2xl font-bold text-[#15803D]">
              {summary?.equipment_availability_pct ?? 0}%
            </p>
          </div>
          <div className="rounded-2xl border border-orange-200/70 bg-[#FFF7ED] p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-[#C2410C]">Pannes actives</p>
              {(detail?.equipments.filter((e) => e.status === "Indisponible").length ?? 0) > 0 && (
                <span className="radar-pulse-red h-2.5 w-2.5 rounded-full bg-[#E07A5F]" />
              )}
            </div>
            <p className="kpi-num font-heading mt-1 text-2xl font-bold text-[#C2410C]">
              {detail?.equipments.filter((e) => e.status === "Indisponible").length ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200/70 bg-[#FFFBEB] p-3.5">
            <p className="text-[11px] font-medium text-[#B45309]">Signalements ouverts</p>
            <p className="kpi-num font-heading mt-1 text-2xl font-bold text-[#B45309]">
              {detail?.complaints.filter((c) => c.status !== "Résolue").length ?? 0}
            </p>
          </div>
        </div>
      </section>

      {loading && !detail ? (
        <div className="glass-card p-6 text-center text-xs text-slate-500">
          Chargement des contrôles de l'établissement...
        </div>
      ) : detail ? (
        <div className="animate-fade-up stagger-1 grid gap-4 lg:grid-cols-2">
          {/* LEFT EXECUTIVE COLUMN: 1-Click Services & Equipment Matrix */}
          <div className="space-y-4">
          <section className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#1E5B84]" />
                <h2 className="text-sm font-bold text-slate-900">
                  Contrôle 1-clic des Services
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">Sync temps réel</span>
            </div>

            <div className="divide-y divide-slate-100">
              {detail.services.map((svc) => (
                <div
                  key={svc.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{svc.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {svc.note || "Statut opérationnel"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {STATUS_OPTIONS.map((st) => {
                      const active = svc.status === st;
                      const activeClass =
                        st === "Disponible"
                          ? "bg-[#15803D] text-white border-[#15803D]"
                          : st === "Perturbé"
                          ? "bg-[#D97706] text-white border-[#D97706]"
                          : "bg-[#C2410C] text-white border-[#C2410C]";
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={busyKey === `svc-${svc.id}`}
                          onClick={() => handleServiceToggle(svc.id, st)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                            active
                              ? activeClass
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[#1E5B84]" />
                <h2 className="text-sm font-bold text-slate-900">
                  Équipements & Plateau Technique ({detail.equipments.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowBreakdownModal(true)}
                className="text-xs font-semibold text-[#1E5B84] hover:underline"
              >
                + Nouvelle panne
              </button>
            </div>

            {detail.equipments.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Aucun équipement lourd enregistré pour cet établissement.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {detail.equipments.map((eq) => (
                  <div key={eq.id} className="space-y-2 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {eq.name}{" "}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {eq.equipment_type}
                          </span>
                        </p>
                        {eq.breakdown_reason && (
                          <p className="text-[11px] text-red-700">
                            {eq.breakdown_reason}
                            {eq.estimated_repair_date && ` · Reprise : ${eq.estimated_repair_date}`}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {STATUS_OPTIONS.map((st) => {
                          const active = eq.status === st;
                          const activeClass =
                            st === "Disponible"
                              ? "bg-[#10B981] text-white border-[#10B981]"
                              : st === "Perturbé"
                              ? "bg-[#F59E0B] text-white border-[#F59E0B]"
                              : "bg-[#EF4444] text-white border-[#EF4444]";
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={busyKey === `eq-${eq.id}`}
                              onClick={() => handleEquipmentToggle(eq.id, st)}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                active
                                  ? activeClass
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          </div>

          {/* RIGHT EXECUTIVE COLUMN: Patient Alerts & Citizen Complaints Resolution */}
          <div className="space-y-4">
          <section className="glass-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <BellPlus className="h-4 w-4 text-[#1E5B84]" />
              <h2 className="text-sm font-bold text-slate-900">
                Alertes Patients ({detail.alerts.filter((a) => a.is_active).length} actives)
              </h2>
            </div>

            <form onSubmit={handlePublishAlert} className="space-y-2.5 rounded-xl bg-slate-50 p-3 text-xs">
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={alertSeverity}
                  onChange={(e) =>
                    setAlertSeverity(e.target.value as "info" | "warning" | "critical")
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium"
                >
                  <option value="info">Information</option>
                  <option value="warning">Avertissement</option>
                  <option value="critical">Critique (Rouge)</option>
                </select>
                <input
                  required
                  minLength={3}
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  placeholder="Titre de l'alerte patient..."
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2"
                />
              </div>
              <textarea
                required
                minLength={5}
                rows={2}
                value={alertMessage}
                onChange={(e) => setAlertMessage(e.target.value)}
                placeholder="Message affiché aux patients (ex. affluence, maintenance, réorientation)..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={busyKey === "alert-form"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E5B84] px-3.5 py-1.5 font-semibold text-white hover:bg-[#154261]"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Publier l'alerte patient</span>
              </button>
            </form>

            <div className="mt-3 space-y-2">
              {detail.alerts.map((al) => (
                <div
                  key={al.id}
                  className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                    al.is_active
                      ? "border-amber-200 bg-amber-50/70"
                      : "border-slate-200 bg-slate-50 opacity-60"
                  }`}
                >
                  <div>
                    <p className="font-bold text-slate-900">{al.title}</p>
                    <p className="text-slate-600">{al.message}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `alert-${al.id}`}
                    onClick={() => handleToggleAlert(al.id, !al.is_active)}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {al.is_active ? "Archiver" : "Réactiver"}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#1E5B84]" />
                <h2 className="text-sm font-bold text-slate-900">
                  Traitement des Réclamations ({detail.complaints.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => loadDetail(detail.id)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5B84] hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Actualiser
              </button>
            </div>

            {detail.complaints.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Aucune réclamation citoyenne pour cet établissement.
              </p>
            ) : (
              <div className="space-y-3">
                {detail.complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {c.category} · {c.service_name}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          c.status === "Résolue"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : c.status === "En cours"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-slate-300 bg-white text-slate-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{c.description}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Citoyen : {c.citizen_name} · {c.created_at.slice(0, 10)}
                    </p>

                    <div className="mt-2 space-y-2">
                      <input
                        value={noteDrafts[c.id] ?? c.response_note ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Note de réponse officielle au citoyen..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        {c.status !== "En cours" && c.status !== "Résolue" && (
                          <button
                            type="button"
                            disabled={busyKey === `comp-${c.id}`}
                            onClick={() => handleUpdateComplaint(c.id, "En cours", c.response_note)}
                            className="rounded-lg bg-[#F59E0B] px-3 py-1 text-[11px] font-semibold text-white hover:bg-amber-600"
                          >
                            Passer En cours
                          </button>
                        )}
                        {c.status !== "Résolue" && (
                          <button
                            type="button"
                            disabled={busyKey === `comp-${c.id}`}
                            onClick={() => handleUpdateComplaint(c.id, "Résolue", c.response_note)}
                            className="rounded-lg bg-[#10B981] px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                          >
                            Marquer Résolue
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          </div>
        </div>
      ) : null}

      {showBreakdownModal && detail && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Déclarer une panne — {detail.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowBreakdownModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleDeclareBreakdown} className="mt-4 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-700">Nom de l'équipement</span>
                <input
                  required
                  minLength={2}
                  value={eqName}
                  onChange={(e) => setEqName(e.target.value)}
                  placeholder="Ex. Scanner TDM Urgences, Bloc Salle 1..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="font-semibold text-slate-700">Type d'équipement</span>
                  <select
                    value={eqType}
                    onChange={(e) =>
                      setEqType(e.target.value as (typeof EQUIPMENT_TYPES)[number])
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {EQUIPMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Réparation estimée</span>
                  <input
                    type="date"
                    value={eqRepairDate}
                    onChange={(e) => setEqRepairDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-semibold text-slate-700">Motif de la panne</span>
                <textarea
                  required
                  minLength={4}
                  rows={3}
                  value={eqReason}
                  onChange={(e) => setEqReason(e.target.value)}
                  placeholder="Décrivez la nature de la panne technique..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBreakdownModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busyKey === "breakdown-form"}
                  className="rounded-xl bg-[#EF4444] px-4 py-2 font-semibold text-white hover:bg-red-600"
                >
                  Enregistrer la panne
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
