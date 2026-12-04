import { AudioLines } from "lucide-react";
import { cn } from "../lib/cn";

interface AppLogoProps {
  light?: boolean;
  compact?: boolean;
  className?: string;
}

export const AppLogo = ({ light = false, compact = false, className }: AppLogoProps) => (
  <span className={cn("inline-flex items-center gap-2.5", className)}>
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-gradient-to-br from-brand-400 via-brand-600 to-brand-900 shadow-lg shadow-brand-900/25 ring-1 ring-white/15">
      <AudioLines className="h-[18px] w-[18px] text-white" strokeWidth={2.2} />
    </span>
    {!compact && (
      <span
        className={cn(
          "text-[15px] font-semibold tracking-[-0.02em]",
          light ? "text-white" : "text-ink-950",
        )}
      >
        MeetBrief
      </span>
    )}
  </span>
);
