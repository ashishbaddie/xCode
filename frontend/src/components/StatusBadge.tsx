import type { MeetingStatus } from "@meetbrief/shared";
import { cn } from "../lib/cn";

const STATUS: Record<
  MeetingStatus,
  { label: string; classes: string; dot: string }
> = {
  created: {
    label: "Ready",
    classes: "border-slate-200 bg-slate-50 text-slate-600",
    dot: "bg-slate-400",
  },
  recording: {
    label: "Recording",
    classes: "border-rose-200 bg-rose-50 text-rose-700",
    dot: "bg-rose-500 animate-pulse-soft",
  },
  processing: {
    label: "Processing",
    classes: "border-amber-200 bg-amber-50 text-amber-700",
    dot: "bg-amber-500 animate-pulse-soft",
  },
  completed: {
    label: "Completed",
    classes: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
  },
  failed: {
    label: "Failed",
    classes: "border-rose-200 bg-rose-50 text-rose-700",
    dot: "bg-rose-500",
  },
};

interface StatusBadgeProps {
  status: MeetingStatus;
  className?: string;
}

export const StatusBadge = ({ status, className }: StatusBadgeProps) => {
  const config = STATUS[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-[0.01em]",
        config.classes,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} aria-hidden="true" />
      {config.label}
    </span>
  );
};
