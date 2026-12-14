import { useState } from "react";
import { Bot, Calculator, Send, Sparkles } from "lucide-react";
import { api } from "../api";
import type { AiChatResponse, AiMetricPill, AiSimulateAction } from "../types";

interface HcpAiPanelProps {
  onTriggerSimulate: (action: AiSimulateAction) => void;
}

const HCP_CHIPS = [
  "Identifier les 3 déserts médicaux prioritaires",
  "Impact des pannes actuelles sur la région TTA",
  "Où implanter un nouveau CHP en priorité ?",
];

const TONE_CLASS: Record<AiMetricPill["tone"], string> = {
  info: "border-sky-200 bg-[#EAF2F8] text-[#1E5B84]",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-red-200 bg-red-50 text-red-800",
};

function renderFormattedText(text: string) {
  return text.split("\n").map((line, idx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <p key={idx} className={idx > 0 ? "mt-1.5" : ""}>
        {parts.map((part, i) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={i} className="font-semibold text-slate-900">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </p>
    );
  });
}

export function HcpAiPanel({ onTriggerSimulate }: HcpAiPanelProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [response, setResponse] = useState<AiChatResponse | null>(null);

  const askAnalyst = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed || loading) return;
    setLastPrompt(trimmed);
    setQuery("");
    setLoading(true);
    try {
      const res = await api.aiChat({ mode: "hcp", message: trimmed });
      setResponse(res);
    } finally {
      setLoading(false);
    }
  };

  const simAction =
    response?.action?.type === "simulate" ? response.action : null;

  return (
    <section className="glass-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F5C5C] px-5 py-3.5 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-white/15">
            <Bot className="h-4 w-4 text-[#A7F3D0]" />
          </div>
          <div>
            <h2 className="font-heading text-sm font-bold">
              Analyste Territorial IA • Observatoire HCP
            </h2>
            <p className="text-[11px] text-teal-100">
              Synthèses chiffrées en direct sur RGPH 2024, pannes et déserts médicaux TTA
            </p>
          </div>
        </div>
        <span className="rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-semibold">
          {response?.engine === "gemini+sql" ? "Gemini + SQLite" : "Moteur SQL Local"}
        </span>
      </div>

      <div className="space-y-3.5 p-5">
        <div className="flex flex-wrap gap-2">
          {HCP_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => askAnalyst(chip)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0F5C5C]/25 bg-[#F0F7F6] px-3.5 py-1.5 text-xs font-semibold text-[#0F5C5C] transition hover:bg-[#0F5C5C] hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{chip}</span>
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAnalyst(query);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Posez une question territoriale (ex. bilan des pannes, où construire un CSR2, synthèse TTA)..."
            className="flex-1 rounded-full border border-stone-200 bg-[#FAF8F5] px-4 py-2 text-xs focus:border-[#0F5C5C] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0F5C5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0B4747] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Analyser</span>
          </button>
        </form>

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            Interrogation de la base RGPH 2024 et des disponibilités temps réel...
          </div>
        )}

        {!loading && response && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs">
            {lastPrompt && (
              <p className="text-[11px] font-semibold text-slate-500">
                Analyse : « {lastPrompt} »
              </p>
            )}

            {response.metrics && response.metrics.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {response.metrics.map((m) => (
                  <div
                    key={m.label}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                      TONE_CLASS[m.tone]
                    }`}
                  >
                    <span className="opacity-80">{m.label} : </span>
                    <strong>{m.value}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="leading-relaxed text-slate-700">
              {renderFormattedText(response.reply)}
            </div>

            {simAction && (
              <button
                type="button"
                onClick={() => onTriggerSimulate(simAction)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600"
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>
                  Lancer la simulation {simAction.facility_type} à {simAction.province}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
