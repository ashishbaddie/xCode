import type {
  CreateMeetingRequest,
  Meeting,
  MeetingNotes,
  PublicNotes,
  ShareResponse,
  TranscriptSegment,
} from "@meetbrief/shared";
import { api, type CatchUpResponse } from "../lib/api";
import { USE_MOCK_DATA } from "../mocks/config";
import { mockMeetingRepository, type MockCompletionInput } from "../mocks/repository";

let sessionPromise: Promise<{ ready: true }> | null = null;

const ensureWorkspaceSession = (): Promise<{ ready: true }> => {
  if (USE_MOCK_DATA) {
    return Promise.resolve({ ready: true });
  }

  if (!sessionPromise) {
    sessionPromise = api.ensureSession().catch((error: unknown) => {
      sessionPromise = null;
      throw error;
    });
  }

  return sessionPromise;
};

export type CompleteMockMeetingInput = {
  notes: MeetingNotes;
  transcript: TranscriptSegment[];
  durationMs: number;
};

export const meetingService = {
  ensureWorkspaceSession,

  async listMeetings(): Promise<Meeting[]> {
    await ensureWorkspaceSession();
    return USE_MOCK_DATA ? mockMeetingRepository.list() : api.listMeetings();
  },

  async getMeeting(meetingId: string): Promise<Meeting> {
    await ensureWorkspaceSession();
    return USE_MOCK_DATA ? mockMeetingRepository.get(meetingId) : api.getMeeting(meetingId);
  },

  async createMeeting(payload: CreateMeetingRequest): Promise<Meeting> {
    await ensureWorkspaceSession();
    return USE_MOCK_DATA ? mockMeetingRepository.create(payload) : api.createMeeting(payload);
  },

  async shareMeeting(meetingId: string): Promise<ShareResponse> {
    await ensureWorkspaceSession();
    return USE_MOCK_DATA ? mockMeetingRepository.share(meetingId) : api.shareMeeting(meetingId);
  },

  async deleteMeeting(meetingId: string): Promise<void> {
    await ensureWorkspaceSession();
    if (USE_MOCK_DATA) return;
    await api.deleteMeeting(meetingId);
  },

  async catchUp(meetingId: string): Promise<CatchUpResponse> {
    await ensureWorkspaceSession();
    return api.catchUp(meetingId);
  },

  async getPublicNotes(token: string): Promise<PublicNotes> {
    return USE_MOCK_DATA ? mockMeetingRepository.publicNotes(token) : api.getPublicNotes(token);
  },

  /**
   * Temporary B1 bridge. A2/B2 will replace this with meeting:stop,
   * server finalization and summary:ready.
   */
  async completeMockMeeting(
    meetingId: string,
    input: CompleteMockMeetingInput,
  ): Promise<Meeting> {
    if (!USE_MOCK_DATA) {
      throw new Error("Mock completion is only available in development.");
    }
    return mockMeetingRepository.complete(meetingId, input satisfies MockCompletionInput);
  },
};
