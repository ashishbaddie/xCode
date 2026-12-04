import { cn } from "../lib/cn";

const PALETTES = [
  "bg-brand-100 text-brand-700 ring-brand-200",
  "bg-amber-100 text-amber-800 ring-amber-200",
  "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "bg-sky-100 text-sky-800 ring-sky-200",
  "bg-rose-100 text-rose-800 ring-rose-200",
  "bg-violet-100 text-violet-800 ring-violet-200",
];

const hashSpeaker = (speaker: string): number => {
  let hash = 0;
  for (let index = 0; index < speaker.length; index += 1) {
    hash = (hash * 31 + speaker.charCodeAt(index)) % 997;
  }
  return hash;
};

const labelFor = (speaker: string): string => {
  if (/unknown/i.test(speaker)) {
    return "?";
  }

  const numbered = speaker.match(/^Speaker\s+(\d+)$/i);
  if (numbered?.[1]) {
    return `S${numbered[1]}`;
  }

  const words = speaker.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.charAt(0) ?? ""}${words[1]?.charAt(0) ?? ""}`.toUpperCase();
  }

  return speaker.charAt(0).toUpperCase() || "?";
};

interface SpeakerAvatarProps {
  speaker: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-[11px]",
  lg: "h-11 w-11 text-xs",
};

export const SpeakerAvatar = ({ speaker, size = "md", className }: SpeakerAvatarProps) => {
  const palette = PALETTES[hashSpeaker(speaker) % PALETTES.length];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold tracking-[0.02em] ring-1",
        SIZES[size],
        palette,
        className,
      )}
      title={speaker}
      aria-hidden="true"
    >
      {labelFor(speaker)}
    </span>
  );
};
