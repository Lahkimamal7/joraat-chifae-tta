import { useState } from "react";
import { Bot, MessageCircle, Navigation, Send, ShieldAlert, Sparkles, X } from "lucide-react";
import { api } from "../api";
import type { AiChatResponse, AiRouteAction, OriginPoint } from "../types";

interface PatientAiCopilotProps {
  origin: OriginPoint;
  mobileFrame: boolean;
  onApplyRoute: (action: AiRouteAction) => void;
}

interface ChatEntry {
  id: number;
  role: "user" | "assistant";
  text: string;
  response?: AiChatResponse;
}

const DEMO_PROMPTS = [
  "Urgence pédiatrique à Tanger",
  "Où faire un scanner disponible ?",
  "sbitar dial l'urgences f Tetouan",
  "Maternité disponible proche de Ketama",
];

function renderFormattedText(text: string) {
  return text.split("\n").map((line, idx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <p key={idx} className={idx > 0 ? "mt-1" : ""}>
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

export function PatientAiCopilot({
  origin,
  mobileFrame,
  onApplyRoute,
}: PatientAiCopilotProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 1,
      role: "assistant",
      text: "Bonjour ! Je suis le **Guide Santé Joraat Chifae**. Expliquez-moi votre besoin en français ou en darija (ex. *scanner à Tanger*, *sbitar dial l'urgences*) et je vous oriente vers l'équipe médicale disponible la plus proche.",
    },
  ]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { id: Date.now(), role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);
    try {
      const res = await api.aiChat({
        mode: "patient",
        message: trimmed,
        origin_lat: origin.lat,
        origin_lng: origin.lng,
      });
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: "assistant", text: res.reply, response: res },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: "assistant",
          text: "Impossible de joindre Joraat Chifae AI pour le moment. Réessayez dans un instant.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const panel = (
    <div
      className={`flex flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-2xl ${
        mobileFrame ? "w-full" : "w-[380px] max-w-[92vw]"
      }`}
    >
      <div className="flex items-center justify-between bg-[#0F5C5C] px-4 py-3 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-white/15">
            <Bot className="h-4 w-4 text-[#A7F3D0]" />
          </div>
          <div>
            <p className="font-heading text-xs font-bold">Guide Santé Joraat Chifae</p>
            <p className="text-[10px] text-teal-100">Français & Darija • Disponibilités en direct</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full p-1 text-teal-100 hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-stone-200/70 bg-[#FAF8F5] px-3.5 py-2.5">
        {DEMO_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => sendMessage(prompt)}
            className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#0F5C5C] transition hover:border-[#0F5C5C]/50 hover:bg-[#F0F7F6]"
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="max-h-[300px] space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {messages.map((msg) => {
          const routeAction =
            msg.response?.action?.type === "route" ? msg.response.action : null;
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#0F5C5C] text-white"
                    : "border border-stone-200/70 bg-[#F0F7F6] text-[#1C1917]"
                }`}
              >
                {msg.role === "user" ? msg.text : renderFormattedText(msg.text)}

                {routeAction && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyRoute(routeAction);
                      if (!mobileFrame) setOpen(false);
                    }}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#15803D] px-3.5 py-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-emerald-800"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>
                      Afficher l'itinéraire sur la carte ({routeAction.travel_time_min} min)
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F7F6] px-3 py-1.5 text-[11px] text-[#0F5C5C]">
            <Sparkles className="h-3 w-3 animate-pulse" />
            Recherche des équipes disponibles...
          </div>
        )}
      </div>

      <div className="flex items-start gap-1.5 border-t border-amber-200/80 bg-[#FFFBEB] px-3.5 py-2 text-[10px] text-[#B45309]">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
        <span>
          Orientation uniquement — ne remplace pas un avis médical. Urgence vitale :{" "}
          <strong>141 / 15</strong>.
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 border-t border-stone-200/70 bg-white p-2.5"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ex. Scanner à Tanger, sbitar..."
          className="flex-1 rounded-full border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs focus:border-[#0F5C5C] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F5C5C] text-white transition hover:bg-[#0B4747] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );

  if (mobileFrame) {
    return (
      <div className="pt-1">
        {open ? (
          panel
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0F5C5C] px-4 py-3 text-xs font-bold text-white shadow-md transition hover:bg-[#0B4747]"
          >
            <Bot className="h-4 w-4 text-[#A7F3D0]" />
            <span>Ouvrir le Guide Santé (Français / Darija)</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-[900]">
      {open ? (
        panel
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ai-breathe inline-flex items-center gap-2 rounded-full bg-[#0F5C5C] px-4 py-3 text-xs font-bold text-white transition hover:scale-[1.02] hover:bg-[#0B4747]"
        >
          <MessageCircle className="h-4 w-4 text-[#A7F3D0]" />
          <span>Guide Santé Joraat Chifae</span>
        </button>
      )}
    </div>
  );
}
