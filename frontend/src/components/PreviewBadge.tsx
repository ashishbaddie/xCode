import { FlaskConical } from "lucide-react";
import { cn } from "../lib/cn";
import { USE_MOCK_DATA } from "../mocks/config";

interface PreviewBadgeProps {
  className?: string;
  label?: string;
}

export const PreviewBadge = ({ className, label = "Preview data" }: PreviewBadgeProps) => {
  if (!USE_MOCK_DATA) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800",
        className,
      )}
    >
      <FlaskConical className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
};
