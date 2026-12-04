import { createHash } from "node:crypto";
import type { TranscriptSegment } from "@meetbrief/shared";
import type { AssemblyAITurnMessage, AssemblyAIWord } from "./assemblyai.js";

/** Never invent an identity when diarization has not assigned a speaker. */
export const UNKNOWN_SPEAKER = "Speaker unknown";

const normalizeText = (text: string): string => text.replace(/\s+/g, " ").trim();

const finiteNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const speakerLabel = (speaker: string | undefined): string => {
  if (!speaker || typeof speaker !== "string") {
    return UNKNOWN_SPEAKER;
  }
  const trimmed = speaker.trim();
  if (trimmed.length === 0 || trimmed.toUpperCase() === "PENDING") {
    return UNKNOWN_SPEAKER;
  }
  // If speaker is already formatted (e.g. "Speaker A" or "A"), map single letters or labels
  if (/^speaker\s+/i.test(trimmed)) {
    return normalizeText(trimmed);
  }
  return `Speaker ${trimmed.toUpperCase()}`;
};

const wordText = (word: AssemblyAIWord): string =>
  normalizeText(word.text ?? "");

const wordStartMs = (word: AssemblyAIWord): number | null => {
  const start = finiteNumber(word.start);
  return start === null ? null : Math.max(0, Math.round(start));
};

const wordEndMs = (word: AssemblyAIWord): number | null => {
  const end = finiteNumber(word.end);
  return end === null ? null : Math.max(0, Math.round(end));
};

/**
 * Deterministic IDs make provider re-sends idempotent: the same audio range and
 * speaker always maps to the same row, while a revised text updates that row.
 */
const finalSegmentId = (
  meetingId: string,
  speaker: string,
  startTime: number,
  endTime: number,
): string => {
  const digest = createHash("sha256")
    .update(`${meetingId}\u0000${speaker}\u0000${startTime}\u0000${endTime}`, "utf8")
    .digest("hex")
    .slice(0, 32);
  return `seg_${digest}`;
};

interface SpeakerGroup {
  speaker: string;
  words: AssemblyAIWord[];
}

const groupWordsBySpeaker = (words: AssemblyAIWord[]): SpeakerGroup[] => {
  const groups: SpeakerGroup[] = [];
  let current: SpeakerGroup | null = null;

  for (const word of words) {
    if (wordText(word).length === 0) {
      continue;
    }
    const speaker = speakerLabel(word.speaker);
    if (!current || current.speaker !== speaker) {
      current = { speaker, words: [] };
      groups.push(current);
    }
    current.words.push(word);
  }

  return groups;
};

/**
 * Converts one final AssemblyAI Turn message into contract segments.
 * Words are grouped into consecutive same-speaker runs.
 */
export const buildFinalSegments = (
  meetingId: string,
  message: AssemblyAITurnMessage,
): TranscriptSegment[] => {
  const words = (message.words ?? []).filter((w) => word_is_final(w) && wordText(w).length > 0);
  const turnSpeaker = speakerLabel(message.speaker_label);

  const groups = groupWordsBySpeaker(words);
  if (groups.length === 0) {
    const text = normalizeText(message.transcript ?? "");
    if (text.length === 0) {
      return [];
    }
    const starts = words.map(wordStartMs).filter((v): v is number => v !== null);
    const ends = words.map(wordEndMs).filter((v): v is number => v !== null);
    const startTime = starts.length > 0 ? Math.min(...starts) : 0;
    const endTime = Math.max(startTime, ends.length > 0 ? Math.max(...ends) : startTime + 1000);
    const speaker = turnSpeaker !== UNKNOWN_SPEAKER ? turnSpeaker : UNKNOWN_SPEAKER;

    return [
      {
        id: finalSegmentId(meetingId, speaker, startTime, endTime),
        meetingId,
        speaker,
        text,
        startTime,
        endTime,
        isFinal: true,
      },
    ];
  }

  const segments: TranscriptSegment[] = [];

  for (const group of groups) {
    const text = normalizeText(group.words.map(wordText).join(" "));
    if (text.length === 0) {
      continue;
    }

    const starts = group.words
      .map(wordStartMs)
      .filter((value): value is number => value !== null);
    const ends = group.words.map(wordEndMs).filter((value): value is number => value !== null);

    const startTime = starts.length > 0 ? Math.min(...starts) : 0;
    const endTime = Math.max(
      startTime,
      ends.length > 0 ? Math.max(...ends) : startTime + 1000,
    );
    const speaker = group.speaker !== UNKNOWN_SPEAKER ? group.speaker : turnSpeaker;

    segments.push({
      id: finalSegmentId(meetingId, speaker, startTime, endTime),
      meetingId,
      speaker,
      text,
      startTime,
      endTime,
      isFinal: true,
    });
  }

  return segments;
};

const word_is_final = (word: AssemblyAIWord): boolean => {
  return word.word_is_final !== false;
};

/**
 * Builds the current (non-final) hypothesis using turn_order for stable identity.
 */
export const buildInterimSegment = (
  meetingId: string,
  message: AssemblyAITurnMessage,
  id: string,
): TranscriptSegment | null => {
  const words = (message.words ?? []).filter((word) => wordText(word).length > 0);
  let text = normalizeText(message.transcript ?? "");
  if (text.length === 0 && words.length > 0) {
    text = normalizeText(words.map(wordText).join(" "));
  }
  if (text.length === 0) {
    return null;
  }

  const starts = words
    .map(wordStartMs)
    .filter((value): value is number => value !== null);
  const ends = words.map(wordEndMs).filter((value): value is number => value !== null);
  const startTime = starts.length > 0 ? Math.min(...starts) : 0;
  const endTime = Math.max(startTime, ends.length > 0 ? Math.max(...ends) : startTime + 1000);

  const firstSpeaker = words.find((w) => w.speaker && w.speaker !== "PENDING")?.speaker;
  const speaker = speakerLabel(firstSpeaker ?? message.speaker_label);

  return {
    id,
    meetingId,
    speaker,
    text,
    startTime,
    endTime,
    isFinal: false,
  };
};

/** Used to avoid re-emitting and re-writing an identical provider re-send. */
export const segmentFingerprint = (segment: TranscriptSegment): string =>
  `${segment.speaker}\u0000${segment.text}\u0000${segment.startTime}\u0000${segment.endTime}`;

export const maxSegmentEndTime = (segments: TranscriptSegment[]): number =>
  segments.reduce((maximum, segment) => Math.max(maximum, segment.endTime), 0);
