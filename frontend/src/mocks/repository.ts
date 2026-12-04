import type {
  CreateMeetingRequest,
  Meeting,
  MeetingNotes,
  PublicNotes,
  ShareResponse,
  TranscriptSegment,
} from "@meetbrief/shared";
import { ApiClientError } from "../lib/api";
import { USE_MOCK_DATA } from "./config";
import { mockMeetings } from "./data";

const wait = (milliseconds = 260): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const clone = <T>(value: T): T => structuredClone(value);

const STORAGE_KEY = "meetbrief:b1-mock-repository:v1";

const INITIAL_SHARE_TOKENS: Array<[string, string]> = [
  ["mtg-roadmap", "roadmap-preview-2026"],
  ["mtg-onboarding", "onboarding-preview-2026"],
];

type StoredRepository = {
  meetings: Meeting[];
  shareTokens: Array<[string, string]>;
};

const isMeeting = (value: unknown): value is Meeting => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<Meeting>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.createdAt === "string" &&
    Array.isArray(candidate.transcript)
  );
};

const loadRepository = (): {
  meetings: Meeting[];
  shareTokens: Map<string, string>;
} => {
  const fallback = {
    meetings: clone(mockMeetings),
    shareTokens: new Map<string, string>(INITIAL_SHARE_TOKENS),
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }

    const parsed = JSON.parse(raw) as Partial<StoredRepository>;
    if (
      !Array.isArray(parsed.meetings) ||
      !parsed.meetings.every(isMeeting) ||
      !Array.isArray(parsed.shareTokens)
    ) {
      return fallback;
    }

    const tokens = parsed.shareTokens.filter(
      (entry): entry is [string, string] =>
        Array.isArray(entry) &&
        typeof entry[0] === "string" &&
        typeof entry[1] === "string",
    );

    return {
      meetings: parsed.meetings,
      shareTokens: new Map(tokens),
    };
  } catch {
    return fallback;
  }
};

const repositoryState = USE_MOCK_DATA
  ? loadRepository()
  : {
      meetings: clone(mockMeetings),
      shareTokens: new Map<string, string>(INITIAL_SHARE_TOKENS),
    };
let meetings: Meeting[] = repositoryState.meetings;
const shareTokens = repositoryState.shareTokens;

const tokenToMeeting = new Map<string, string>(
  Array.from(shareTokens.entries()).map(([meetingId, token]) => [token, meetingId]),
);

const persist = (): void => {
  try {
    const stored: StoredRepository = {
      meetings,
      shareTokens: Array.from(shareTokens.entries()),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Private browsing can reject storage. The preview still works in this tab.
  }
};

const findMeeting = (meetingId: string): Meeting => {
  const meeting = meetings.find((item) => item.id === meetingId);
  if (!meeting) {
    throw new ApiClientError("MEETING_NOT_FOUND", "Meeting not found.", 404);
  }
  return meeting;
};

const shareUrlFor = (token: string): string =>
  `${window.location.origin}/share/${encodeURIComponent(token)}`;

const publicNotesFor = (meeting: Meeting): PublicNotes => {
  if (!meeting.notes) {
    throw new ApiClientError("INVALID_STATE", "Notes are not ready for this meeting.", 409);
  }

  return {
    title: meeting.title,
    createdAt: meeting.createdAt,
    durationMs: meeting.durationMs,
    notes: clone(meeting.notes),
  };
};

export type MockCompletionInput = {
  notes: MeetingNotes;
  transcript: TranscriptSegment[];
  durationMs: number;
};

/**
 * In-memory fixture repository for B1. It mirrors the documented REST
 * behaviours but never writes to a database or contacts a provider.
 */
export const mockMeetingRepository = {
  async list(): Promise<Meeting[]> {
    await wait();
    return clone(meetings);
  },

  async get(meetingId: string): Promise<Meeting> {
    await wait(180);
    return clone(findMeeting(meetingId));
  },

  async create(payload: CreateMeetingRequest): Promise<Meeting> {
    await wait(320);

    if (!payload.consentAccepted) {
      throw new ApiClientError("INVALID_CONSENT", "Consent is required before recording.", 400);
    }

    const title = payload.title.trim();
    if (title.length === 0) {
      throw new ApiClientError("INVALID_TITLE", "Meeting title is required.", 400);
    }

    const meeting: Meeting = {
      id: crypto.randomUUID(),
      title,
      status: "created",
      source: payload.source,
      createdAt: new Date().toISOString(),
      durationMs: 0,
      notes: null,
      transcript: [],
    };

    meetings = [meeting, ...meetings];
    persist();
    return clone(meeting);
  },

  async complete(meetingId: string, input: MockCompletionInput): Promise<Meeting> {
    await wait(420);
    const meeting = findMeeting(meetingId);

    meeting.status = "completed";
    meeting.durationMs = input.durationMs;
    meeting.transcript = clone(input.transcript);
    meeting.notes = {
      ...clone(input.notes),
      title: meeting.title,
    };

    persist();
    return clone(meeting);
  },

  async share(meetingId: string): Promise<ShareResponse> {
    await wait(260);
    const meeting = findMeeting(meetingId);

    if (meeting.status !== "completed" || !meeting.notes) {
      throw new ApiClientError(
        "INVALID_STATE",
        "Only completed meetings with notes can be shared.",
        409,
      );
    }

    let token = shareTokens.get(meeting.id);
    if (!token) {
      token = crypto.randomUUID().replaceAll("-", "");
      shareTokens.set(meeting.id, token);
      tokenToMeeting.set(token, meeting.id);
      persist();
    }

    return { shareUrl: shareUrlFor(token) };
  },

  async publicNotes(token: string): Promise<PublicNotes> {
    await wait(240);
    const meetingId = tokenToMeeting.get(token);
    if (!meetingId) {
      throw new ApiClientError("INVALID_SHARE_TOKEN", "This share link is no longer available.", 404);
    }

    return publicNotesFor(findMeeting(meetingId));
  },
};
