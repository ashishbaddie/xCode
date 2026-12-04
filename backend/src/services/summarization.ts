import type { ActionItem, MeetingNotes, TranscriptSegment } from "@meetbrief/shared";
import { ApiError, ERROR_CODES } from "../http/errors.js";
import type { SummarizationHandler, SummarizationInput } from "../socket.js";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_TIMEOUT_MS = 30_000;

const formatTimestamp = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

const normalizeOptionalField = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.toLowerCase() === "null" ||
    trimmed.toLowerCase() === "none" ||
    trimmed.toLowerCase() === "unassigned"
  ) {
    return null;
  }
  return trimmed;
};

const parseMeetingNotes = (rawText: string, fallbackTitle: string): MeetingNotes => {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const title =
    typeof parsed.title === "string" && parsed.title.trim().length > 0
      ? parsed.title.trim()
      : fallbackTitle;
  const summary = typeof parsed.summary === "string" ? parsed.summary.trim() : "";
  if (summary.length === 0) {
    throw new Error("Gemini response missing summary.");
  }

  const decisions = Array.isArray(parsed.decisions)
    ? parsed.decisions
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];

  const actionItems: ActionItem[] = Array.isArray(parsed.actionItems)
    ? parsed.actionItems
        .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
        .map((item) => ({
          task: typeof item.task === "string" ? item.task.trim() : "",
          owner: normalizeOptionalField(item.owner),
          deadline: normalizeOptionalField(item.deadline),
        }))
        .filter((item) => item.task.length > 0)
    : [];

  return { title, summary, decisions, actionItems };
};

const buildPrompt = (input: SummarizationInput): string => {
  const lines = input.transcript.map(
    (segment: TranscriptSegment) =>
      `[${formatTimestamp(segment.startTime)}] ${segment.speaker}: ${segment.text}`,
  );

  return [
    "Summarize the following meeting transcript into structured JSON matching this exact schema:",
    '{ "title": string, "summary": string, "decisions": string[], "actionItems": [{ "task": string, "owner": string | null, "deadline": string | null }] }',
    "Rules:",
    "- Base everything strictly on the transcript.",
    "- Keep summary concise and factual.",
    "- List only explicit decisions made in the meeting.",
    "- For actionItems, set owner or deadline to null if not explicitly stated. Never fabricate owners or deadlines.",
    `Meeting title: ${input.title}`,
    "Transcript:",
    ...lines,
  ].join("\n");
};

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

export const createGeminiSummarizer = (
  apiKey: string | undefined,
  model: string,
): SummarizationHandler => {
  return async (input: SummarizationInput): Promise<MeetingNotes> => {
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: buildPrompt(input) }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API request failed (HTTP ${response.status}).`);
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini API returned an empty response.");
    }

    return parseMeetingNotes(text, input.title);
  };
};

export interface CatchUpSummary {
  discussed: string;
  decisions: string;
  openItems: string;
  fromMs: number;
  toMs: number;
}

const buildCatchUpPrompt = (
  title: string,
  transcript: TranscriptSegment[],
): string => {
  const lines = transcript.map(
    (segment) =>
      `[${formatTimestamp(segment.startTime)}] ${segment.speaker}: ${segment.text}`,
  );

  return [
    "Provide a brief live catch-up for someone who stepped away from the last 3 minutes of this meeting.",
    'Return strict JSON matching this exact schema: { "discussed": string, "decisions": string, "openItems": string }',
    "Rules:",
    "- Base everything strictly on the transcript below. Never invent facts, decisions, owners, or deadlines.",
    '- Keep each field concise (1-3 short sentences or phrases). If no decisions or open items appear, use "None mentioned.".',
    `Meeting title: ${title}`,
    "Transcript:",
    ...lines,
  ].join("\n");
};

export const generateCatchUpSummary = async (
  apiKey: string | undefined,
  model: string,
  input: {
    title: string;
    transcript: TranscriptSegment[];
    fromMs: number;
    toMs: number;
  },
): Promise<CatchUpSummary> => {
  if (!apiKey) {
    throw new ApiError(503, ERROR_CODES.summaryFailed, "Gemini summarization is not configured.");
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: buildCatchUpPrompt(input.title, input.transcript) }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });
  } catch {
    throw new ApiError(502, ERROR_CODES.summaryFailed, "Failed to reach Gemini for catch-up summary.");
  }

  if (!response.ok) {
    throw new ApiError(
      502,
      ERROR_CODES.summaryFailed,
      `Gemini catch-up request failed (HTTP ${response.status}).`,
    );
  }

  const data = (await response.json()) as GeminiResponse;
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new ApiError(502, ERROR_CODES.summaryFailed, "Gemini returned an empty catch-up response.");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new ApiError(502, ERROR_CODES.summaryFailed, "Gemini returned invalid catch-up JSON.");
  }

  const discussed = typeof parsed.discussed === "string" ? parsed.discussed.trim() : "";
  if (discussed.length === 0) {
    throw new ApiError(502, ERROR_CODES.summaryFailed, "Gemini catch-up response missing summary.");
  }

  const decisions =
    typeof parsed.decisions === "string" && parsed.decisions.trim().length > 0
      ? parsed.decisions.trim()
      : "None mentioned.";
  const openItems =
    typeof parsed.openItems === "string" && parsed.openItems.trim().length > 0
      ? parsed.openItems.trim()
      : "None mentioned.";

  return {
    discussed,
    decisions,
    openItems,
    fromMs: input.fromMs,
    toMs: input.toMs,
  };
};
