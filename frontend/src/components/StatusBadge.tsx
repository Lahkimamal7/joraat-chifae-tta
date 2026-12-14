import type { AvailabilityStatus } from "../types";

const STATUS_STYLES: Record<AvailabilityStatus, { bg: string; dot: string }> = {
  Disponible: {
    bg: "bg-[#ECFDF5] text-[#15803D] border-emerald-200/80",
    dot: "bg-[#15803D]",
  },
  Perturbé: {
    bg: "bg-[#FFFBEB] text-[#B45309] border-amber-200/80",
    dot: "bg-[#D97706]",
  },
  Indisponible: {
    bg: "bg-[#FFF7ED] text-[#C2410C] border-orange-200/80",
    dot: "bg-[#E07A5F]",
  },
};

export function StatusBadge({
  status,
  compact = false,
}: {
  status: AvailabilityStatus;
  compact?: boolean;
}) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.Perturbé;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${style.bg} ${
        compact ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}
