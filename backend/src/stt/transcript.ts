import { createHash } from "node:crypto";
import type { TranscriptSegment } from "@meetbrief/shared";
import type { DeepgramResultsMessage, DeepgramWord } from "./deepgram.js";

/** Never invent an identity when diarization has not assigned a speaker. */
export const UNKNOWN_SPEAKER = "Speaker unknown";

const normalizeText = (text: string): string => text.replace(/\s+/g, " ").trim();

const finiteNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const secondsToMs = (seconds: number): number => Math.max(0, Math.round(seconds * 1000));

const speakerLabel = (speaker: number | undefined): string =>
  typeof speaker === "number" && Number.isInteger(speaker) && speaker >= 0
    ? `Speaker ${speaker + 1}`
    : UNKNOWN_SPEAKER;

const firstAlternative = (message: DeepgramResultsMessage) =>
  message.channel?.alternatives?.[0] ?? null;

const wordText = (word: DeepgramWord): string =>
  normalizeText(word.punctuated_word ?? word.word ?? "");

const wordStartMs = (word: DeepgramWord): number | null => {
  const start = finiteNumber(word.start);
  return start === null ? null : secondsToMs(start);
};

const wordEndMs = (word: DeepgramWord): number | null => {
  const end = finiteNumber(word.end);
  return end === null ? null : secondsToMs(end);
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
  words: DeepgramWord[];
}

const groupWordsBySpeaker = (words: DeepgramWord[]): SpeakerGroup[] => {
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

const fallbackTimes = (
  message: DeepgramResultsMessage,
): { startTime: number; endTime: number } => {
  const start = finiteNumber(message.start) ?? 0;
  const duration = finiteNumber(message.duration) ?? 0;
  const startTime = secondsToMs(start);
  const endTime = Math.max(startTime, secondsToMs(start + duration));
  return { startTime, endTime };
};

/**
 * Converts one final Deepgram result into contract segments. Words are grouped
 * into consecutive same-speaker runs and provider seconds are converted to
 * milliseconds exactly once.
 */
export const buildFinalSegments = (
  meetingId: string,
  message: DeepgramResultsMessage,
): TranscriptSegment[] => {
  const alternative = firstAlternative(message);
  if (!alternative) {
    return [];
  }

  const groups = groupWordsBySpeaker(alternative.words ?? []);
  if (groups.length === 0) {
    const text = normalizeText(alternative.transcript ?? "");
    if (text.length === 0) {
      return [];
    }
    const { startTime, endTime } = fallbackTimes(message);
    return [
      {
        id: finalSegmentId(meetingId, UNKNOWN_SPEAKER, startTime, endTime),
        meetingId,
        speaker: UNKNOWN_SPEAKER,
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

    const fallback = fallbackTimes(message);
    const startTime = starts.length > 0 ? Math.min(...starts) : fallback.startTime;
    const endTime = Math.max(
      startTime,
      ends.length > 0 ? Math.max(...ends) : fallback.endTime,
    );

    segments.push({
      id: finalSegmentId(meetingId, group.speaker, startTime, endTime),
      meetingId,
      speaker: group.speaker,
      text,
      startTime,
      endTime,
      isFinal: true,
    });
  }

  return segments;
};

/**
 * Builds the current (non-final) hypothesis. The caller keeps the same `id`
 * while this hypothesis evolves so clients replace text under one stable key.
 */
export const buildInterimSegment = (
  meetingId: string,
  message: DeepgramResultsMessage,
  id: string,
): TranscriptSegment | null => {
  const alternative = firstAlternative(message);
  if (!alternative) {
    return null;
  }

  const words = (alternative.words ?? []).filter((word) => wordText(word).length > 0);
  let text = normalizeText(alternative.transcript ?? "");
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
  const fallback = fallbackTimes(message);
  const startTime = starts.length > 0 ? Math.min(...starts) : fallback.startTime;
  const endTime = Math.max(startTime, ends.length > 0 ? Math.max(...ends) : fallback.endTime);

  return {
    id,
    meetingId,
    speaker: speakerLabel(words[0]?.speaker),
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
