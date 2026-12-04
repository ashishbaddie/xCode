import { useEffect, useRef, type ReactNode } from "react";
import type { TranscriptSegment } from "@meetbrief/shared";
import { cn } from "../lib/cn";
import { formatTimestamp } from "../lib/format";
import { SpeakerAvatar } from "./SpeakerAvatar";

interface TranscriptPanelProps {
  segments: TranscriptSegment[];
  interim?: TranscriptSegment | null;
  autoScroll?: boolean;
  emptyState?: ReactNode;
  className?: string;
}

const TranscriptRow = ({
  segment,
  isInterim = false,
}: {
  segment: TranscriptSegment;
  isInterim?: boolean;
}) => (
  <li className="group flex gap-3.5">
    <SpeakerAvatar speaker={segment.speaker} size="md" className="mt-0.5" />
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-[13px] font-semibold text-ink-900">{segment.speaker}</span>
        <time
          className="text-[11px] font-medium tabular-nums text-slate-400"
          dateTime={`PT${Math.floor(segment.startTime / 1000)}S`}
        >
          {formatTimestamp(segment.startTime)}
        </time>
        {isInterim && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-600">
            <span className="h-1 w-1 rounded-full bg-brand-500 animate-pulse-soft" />
            Interim
          </span>
        )}
      </div>
      <p
        className={cn(
          "mt-1 text-[14px] leading-6",
          isInterim ? "text-slate-500" : "text-slate-700",
        )}
      >
        {segment.text}
        {isInterim && (
          <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse-soft rounded-full bg-brand-500 align-baseline" />
        )}
      </p>
    </div>
  </li>
);

export const TranscriptPanel = ({
  segments,
  interim = null,
  autoScroll = false,
  emptyState,
  className,
}: TranscriptPanelProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoScroll) {
      return;
    }

    const node = scrollRef.current;
    if (node) {
      node.scrollTop = node.scrollHeight;
    }
  }, [autoScroll, segments, interim]);

  const isEmpty = segments.length === 0 && !interim;

  return (
    <div ref={scrollRef} className={cn("scrollbar-subtle overflow-y-auto", className)}>
      {isEmpty ? (
        emptyState ?? (
          <p className="py-8 text-center text-sm text-slate-400">No transcript captured yet.</p>
        )
      ) : (
        <ol className="space-y-5">
          {segments.map((segment) => (
            <TranscriptRow key={segment.id} segment={segment} />
          ))}
          {interim && <TranscriptRow key="active-interim" segment={interim} isInterim />}
        </ol>
      )}
    </div>
  );
};
