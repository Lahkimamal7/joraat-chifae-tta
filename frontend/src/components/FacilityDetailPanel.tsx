import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";
import { api } from "../api";
import { StatusBadge } from "./StatusBadge";
import type { EstablishmentDetail } from "../types";

interface FacilityDetailPanelProps {
  facilityId: number | null;
  onDataChanged: () => void;
}

const COMPLAINT_CATEGORIES = [
  "Équipement en panne",
  "Attente",
  "Service indisponible",
  "Accueil",
  "Accessibilité",
  "Autre",
];

const COMPLAINT_STATUS_CLASS: Record<string, string> = {
  Reçue: "bg-slate-100 text-slate-700 border-slate-200",
  "En cours": "bg-amber-50 text-amber-800 border-amber-200",
  Résolue: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function FacilityDetailPanel({
  facilityId,
  onDataChanged,
}: FacilityDetailPanelProps) {
  const [detail, setDetail] = useState<EstablishmentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [citizenTab, setCitizenTab] = useState<"reviews" | "complaints" | "submit">("reviews");
  const [formMode, setFormMode] = useState<"review" | "complaint">("review");

  const [authorName, setAuthorName] = useState("");
  const [serviceName, setServiceName] = useState("Urgences");
  const [rating, setRating] = useState(4);
  const [comment, setComment] = useState("");
  const [category, setCategory] = useState(COMPLAINT_CATEGORIES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = async (id: number) => {
    setLoading(true);
    try {
      const data = await api.getEstablishmentDetail(id);
      setDetail(data);
      if (data.services.length > 0) {
        setServiceName(data.services[0].name);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!facilityId) {
      setDetail(null);
      return;
    }
    setFeedbackMsg(null);
    setErrorMsg(null);
    loadDetail(facilityId);
  }, [facilityId]);

  if (!facilityId) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
        Sélectionnez un établissement sur la carte ou dans la liste pour consulter son statut officiel certifié et les retours citoyens.
      </div>
    );
  }

  if (loading && !detail) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
        Chargement de la fiche établissement...
      </div>
    );
  }

  if (!detail) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      if (formMode === "review") {
        await api.createReview(detail.id, {
          author_name: authorName,
          service_name: serviceName,
          rating,
          comment,
        });
        setFeedbackMsg("Votre avis citoyen a été publié avec succès.");
        setCitizenTab("reviews");
      } else {
        await api.createComplaint(detail.id, {
          citizen_name: authorName,
          service_name: serviceName,
          category,
          description: comment,
        });
        setFeedbackMsg("Votre réclamation a été enregistrée (statut : Reçue).");
        setCitizenTab("complaints");
      }
      setAuthorName("");
      setComment("");
      await loadDetail(detail.id);
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur lors de l'envoi");
    } finally {
      setSubmitting(false);
    }
  };

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

  const activeAlerts = detail.alerts.filter((a) => a.is_active);
  const brokenEquipments = detail.equipments.filter((eq) => eq.status !== "Disponible");

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* BLOC 1 : DONNÉES OFFICIELLES CERTIFIÉES */}
      <section className="glass-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F5C5C] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#A7F3D0]" />
            <span className="font-heading text-xs font-bold uppercase tracking-wide">
              Statut Officiel Certifié — Équipe Hospitalière
            </span>
          </div>
          <span className="text-[11px] text-teal-100">
            Actualisé : {detail.last_certified_at.replace("T", " à ").slice(0, 18)}
          </span>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="rounded-full bg-[#F0F7F6] px-2.5 py-0.5 text-[11px] font-bold text-[#0F5C5C]">
                {detail.tier} • {detail.tier_label}
              </span>
              <h3 className="font-heading mt-1.5 text-lg font-bold text-[#1C1917]">{detail.name}</h3>
            </div>
            <StatusBadge status={detail.overall_status} />
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#57534E]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#0F5C5C]" />
              {detail.address} ({detail.province})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#0F5C5C]" />
              {detail.phone}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#0F5C5C]" />
              {detail.is_24h ? "Ouvert 24h/24" : "Horaires de jour"} •{" "}
              {detail.beds_count > 0
                ? `${detail.beds_count} lits`
                : "Soins ambulatoires (sans hospitalisation)"}
            </span>
          </div>

          {activeAlerts.length > 0 && (
            <div className="space-y-2">
              {activeAlerts.map((al) => (
                <div
                  key={al.id}
                  className="rounded-2xl border border-orange-200/80 bg-[#FFF7ED] p-3.5 text-xs text-[#1C1917]"
                >
                  <div className="flex items-center gap-1.5 font-bold text-[#C2410C]">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#E07A5F]" />
                    <span>{al.title}</span>
                  </div>
                  <p className="mt-1 text-[#57534E]">{al.message}</p>
                  <p className="mt-1 text-[10px] text-[#C2410C]/80">
                    Communiqué par {al.published_by}
                  </p>
                </div>
              ))}
            </div>
          )}

          {brokenEquipments.length > 0 && (
            <div className="rounded-2xl border border-amber-200/80 bg-[#FFFBEB] p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-[#B45309]">
                <Wrench className="h-3.5 w-3.5 text-[#D97706]" />
                Maintenance technique en cours
              </p>
              <ul className="mt-1.5 space-y-1 text-[#57534E]">
                {brokenEquipments.map((eq) => (
                  <li key={eq.id}>
                    <strong className="text-[#1C1917]">{eq.name}</strong> ({eq.status}) — {eq.breakdown_reason}
                    {eq.estimated_repair_date && (
                      <span className="text-[#B45309]"> • Reprise estimée : {eq.estimated_repair_date}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#57534E]">
              Disponibilité certifiée des services
            </p>
            <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200/80 bg-[#FAF8F5]/50">
              {detail.services.map((svc) => (
                <div
                  key={svc.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#1C1917]">{svc.name}</p>
                    {svc.note && <p className="text-[11px] text-[#57534E]">{svc.note}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {svc.status !== "Indisponible" && (
                      <span className="kpi-num text-[11px] font-medium text-[#57534E]">
                        ~{svc.wait_time_min} min
                      </span>
                    )}
                    <StatusBadge status={svc.status} compact />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* BLOC 2 : VOIX CITOYENNE (STRICTEMENT SÉPARÉE) */}
      <section className="glass-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 bg-[#FAF8F5] px-5 py-3.5">
          <div className="flex items-center gap-2 text-[#1C1917]">
            <MessageSquare className="h-4 w-4 text-[#0F5C5C]" />
            <span className="font-heading text-xs font-bold uppercase tracking-wide">
              Témoignages & Retours Citoyens
            </span>
          </div>
          {detail.avg_rating !== null && (
            <span className="kpi-num inline-flex items-center gap-1 rounded-full bg-white px-3 py-0.5 text-xs font-bold text-[#B45309] shadow-sm">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              {detail.avg_rating}/5 ({detail.reviews.length})
            </span>
          )}
        </div>

        <div className="space-y-3.5 p-5">
          <div className="rounded-2xl border border-stone-200/70 bg-[#F0F7F6]/70 px-3.5 py-2.5 text-[11px] text-[#57534E]">
            <strong className="text-[#0F5C5C]">Transparence des sources :</strong> Ces avis et signalements reflètent l'expérience des patients et restent distincts du statut officiel certifié par l'hôpital.
          </div>

          <div className="flex gap-1 rounded-full bg-[#FAF8F5] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCitizenTab("reviews")}
              className={`flex-1 rounded-full py-1.5 transition ${
                citizenTab === "reviews"
                  ? "bg-white text-[#0F5C5C] shadow-sm"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              Avis ({detail.reviews.length})
            </button>
            <button
              type="button"
              onClick={() => setCitizenTab("complaints")}
              className={`flex-1 rounded-full py-1.5 transition ${
                citizenTab === "complaints"
                  ? "bg-white text-[#0F5C5C] shadow-sm"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              Signalements ({detail.complaints.length})
            </button>
            <button
              type="button"
              onClick={() => setCitizenTab("submit")}
              className={`flex-1 rounded-full py-1.5 transition ${
                citizenTab === "submit"
                  ? "bg-[#0F5C5C] text-white shadow-sm"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              + Partager
            </button>
          </div>

          {feedbackMsg && (
            <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
              {feedbackMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-2xl border border-orange-200 bg-[#FFF7ED] px-3.5 py-2.5 text-xs font-medium text-[#C2410C]">
              {errorMsg}
            </div>
          )}

          {citizenTab === "reviews" && (
            <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
              {detail.reviews.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#57534E]">
                  Aucun témoignage citoyen pour cet établissement.
                </p>
              ) : (
                detail.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-stone-200/70 bg-[#FAF8F5]/80 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0F7F6] text-[11px] font-bold text-[#0F5C5C]">
                          {getInitials(rev.author_name)}
                        </span>
                        <div>
                          <span className="font-bold text-[#1C1917]">{rev.author_name}</span>
                          <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#57534E]">
                            {rev.service_name}
                          </span>
                        </div>
                      </div>
                      <span className="font-bold text-amber-500">
                        {"★".repeat(rev.rating)}
                        <span className="text-stone-300">{"★".repeat(5 - rev.rating)}</span>
                      </span>
                    </div>
                    <p className="mt-2 leading-relaxed text-[#57534E]">{rev.comment}</p>
                    <p className="mt-1.5 text-[10px] text-stone-400">
                      {rev.created_at.replace("T", " ").slice(0, 16)}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {citizenTab === "complaints" && (
            <div className="max-h-[320px] space-y-2.5 overflow-y-auto pr-1">
              {detail.complaints.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Aucune réclamation enregistrée pour cet établissement.
                </p>
              ) : (
                detail.complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {c.category} · {c.service_name}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          COMPLAINT_STATUS_CLASS[c.status] ?? COMPLAINT_STATUS_CLASS.Reçue
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{c.description}</p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Signalé par {c.citizen_name} le {c.created_at.slice(0, 10)}
                    </p>
                    {c.response_note && (
                      <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/80 p-2 text-[11px] text-emerald-900">
                        <strong>Réponse établissement :</strong> {c.response_note}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {citizenTab === "submit" && (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setFormMode("review")}
                  className={`flex-1 rounded-lg border py-1.5 font-semibold ${
                    formMode === "review"
                      ? "border-[#1E5B84] bg-[#EAF2F8] text-[#1E5B84]"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  Publier un avis
                </button>
                <button
                  type="button"
                  onClick={() => setFormMode("complaint")}
                  className={`flex-1 rounded-lg border py-1.5 font-semibold ${
                    formMode === "complaint"
                      ? "border-red-300 bg-red-50 text-red-700"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  Déposer une réclamation
                </button>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="font-medium text-slate-700">Votre nom</span>
                  <input
                    required
                    minLength={2}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Ex. Imad E."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-[#1E5B84] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-medium text-slate-700">Service concerné</span>
                  <select
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-[#1E5B84] focus:outline-none"
                  >
                    {detail.services.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {formMode === "review" ? (
                <div>
                  <span className="font-medium text-slate-700">Note globale</span>
                  <div className="mt-1 flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className={`rounded-lg border px-2.5 py-1 font-bold ${
                          rating >= star
                            ? "border-amber-300 bg-amber-50 text-amber-600"
                            : "border-slate-200 text-slate-400"
                        }`}
                      >
                        {star} ★
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <label className="block">
                  <span className="font-medium text-slate-700">Catégorie</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-[#1E5B84] focus:outline-none"
                  >
                    {COMPLAINT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block">
                <span className="font-medium text-slate-700">
                  {formMode === "review" ? "Votre commentaire" : "Description du signalement"}
                </span>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={
                    formMode === "review"
                      ? "Partagez votre expérience d'accueil ou de prise en charge..."
                      : "Décrivez le problème constaté (panne, attente, accès)..."
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 focus:border-[#1E5B84] focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E5B84] px-4 py-2 font-semibold text-white transition hover:bg-[#154261] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {submitting
                    ? "Envoi en cours..."
                    : formMode === "review"
                    ? "Publier l'avis citoyen"
                    : "Soumettre la réclamation"}
                </span>
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
