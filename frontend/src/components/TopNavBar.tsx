import {
  Building2,
  Compass,
  Globe2,
  HeartHandshake,
  HeartPulse,
  MapPinned,
  Monitor,
  Smartphone,
} from "lucide-react";
import type { SpaceMode } from "../types";

interface TopNavBarProps {
  activeSpace: SpaceMode;
  onSelectSpace: (space: SpaceMode) => void;
  mobileFrame: boolean;
  onToggleMobileFrame: () => void;
  apiOnline: boolean;
  facilitiesCount: number;
}

const SPACES: Array<{ id: SpaceMode; label: string; icon: typeof Compass }> = [
  { id: "patient", label: "Parcours Patient", icon: Compass },
  { id: "staff", label: "Équipe Hospitalière", icon: Building2 },
  { id: "hcp", label: "Observatoire HCP", icon: MapPinned },
];

export function TopNavBar({
  activeSpace,
  onSelectSpace,
  mobileFrame,
  onToggleMobileFrame,
  apiOnline,
  facilitiesCount,
}: TopNavBarProps) {
  return (
    <header className="sticky top-0 z-50 border-b border-stone-200/80 bg-[#FAF8F5]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0F5C5C] text-white shadow-sm">
            <HeartHandshake className="h-5 w-5 text-[#F0F7F6]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading text-base font-bold tracking-tight text-[#1C1917]">
                Joraat Chifae
              </span>
              <span className="rounded-full bg-[#F0F7F6] px-2.5 py-0.5 text-xs font-semibold text-[#0F5C5C]">
                جرعة شفاء
              </span>
              <svg
                viewBox="0 0 64 16"
                className="hidden h-4 w-12 text-[#0F5C5C]/70 sm:block"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M0 9 H14 L19 9 L23 2 L28 14 L33 6 L37 9 H64"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="ecg-line"
                />
              </svg>
            </div>
            <p className="text-[11px] text-[#57534E]">
              Orientation santé humaine • Tanger-Tétouan-Al Hoceima
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-full border border-stone-200/80 bg-white/90 p-1 shadow-sm">
          {SPACES.map((space) => {
            const Icon = space.icon;
            const isActive = activeSpace === space.id;
            return (
              <button
                key={space.id}
                type="button"
                onClick={() => onSelectSpace(space.id)}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-[#0F5C5C] text-white shadow-sm"
                    : "text-[#57534E] hover:bg-[#F0F7F6] hover:text-[#0F5C5C]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{space.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {activeSpace === "patient" && (
            <button
              type="button"
              onClick={onToggleMobileFrame}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                mobileFrame
                  ? "border-[#0F5C5C] bg-[#0F5C5C] text-white"
                  : "border-stone-200 bg-white text-[#57534E] hover:border-[#0F5C5C]/40 hover:text-[#0F5C5C]"
              }`}
              title="Aperçu mobile"
            >
              {mobileFrame ? (
                <>
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Bureau</span>
                </>
              ) : (
                <>
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Mobile</span>
                </>
              )}
            </button>
          )}

          <div className="hidden items-center gap-1.5 rounded-full border border-stone-200/80 bg-white px-3 py-1 text-[11px] font-medium text-[#57534E] md:flex">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? "bg-[#15803D]" : "bg-[#E07A5F]"
              }`}
            />
            <span className="kpi-num">
              {apiOnline ? `${facilitiesCount} structures actives` : "Hors ligne"}
            </span>
          </div>
        </div>
      </div>

      {/* Subtle Institutional & ODD Strip */}
      <div className="border-t border-stone-200/60 bg-[#F0F7F6]/65">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-[11px] sm:px-6">
          <span className="kpi-num font-medium text-[#57534E]">
            Région Tanger-Tétouan-Al Hoceima • <strong className="text-[#1C1917]">RGPH 2024</strong> (4 030 222 hab.)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-semibold text-[#15803D]">
              <HeartPulse className="h-3 w-3" />
              ODD 3 • Santé
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-teal-200/80 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5C5C]">
              <Globe2 className="h-3 w-3" />
              ODD 10 • Équité
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
