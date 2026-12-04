import { create } from "zustand";
import type {
  CreateMeetingRequest,
  Meeting,
  MeetingNotes,
  ShareResponse,
} from "@meetbrief/shared";
import { getErrorMessage } from "../lib/api";
import { meetingService } from "../services/meetingService";

interface MeetingStore {
  meetings: Meeting[];
  activeMeeting: Meeting | null;
  isLoading: boolean;
  isLoadingMeeting: boolean;
  isCreating: boolean;
  isSharing: boolean;
  error: string | null;
  hasLoaded: boolean;
  loadMeetings: (options?: { force?: boolean }) => Promise<void>;
  loadMeeting: (meetingId: string) => Promise<Meeting | null>;
  createMeeting: (payload: CreateMeetingRequest) => Promise<Meeting>;
  updateMeeting: (meeting: Meeting) => void;
  applySummary: (meetingId: string, notes: MeetingNotes) => void;
  shareMeeting: (meetingId: string) => Promise<ShareResponse>;
  deleteMeeting: (meetingId: string) => Promise<void>;
  deletingMeetingId: string | null;
  clearError: () => void;
  clearActiveMeeting: () => void;
}

export const useMeetingStore = create<MeetingStore>((set, get) => ({
  meetings: [],
  activeMeeting: null,
  isLoading: false,
  isLoadingMeeting: false,
  isCreating: false,
  isSharing: false,
  error: null,
  hasLoaded: false,
  deletingMeetingId: null,

  loadMeetings: async (options) => {
    const state = get();
    if (!options?.force && (state.hasLoaded || state.isLoading)) {
      return;
    }

    set({ isLoading: true, error: null });

    try {
      const meetings = await meetingService.listMeetings();
      set({ meetings, isLoading: false, hasLoaded: true });
    } catch (error) {
      set({
        isLoading: false,
        hasLoaded: true,
        error: getErrorMessage(error),
      });
    }
  },

  loadMeeting: async (meetingId) => {
    set({ isLoadingMeeting: true, error: null });

    try {
      const meeting = await meetingService.getMeeting(meetingId);
      set({ activeMeeting: meeting, isLoadingMeeting: false });
      return meeting;
    } catch (error) {
      set({
        activeMeeting: null,
        isLoadingMeeting: false,
        error: getErrorMessage(error),
      });
      return null;
    }
  },

  createMeeting: async (payload) => {
    set({ isCreating: true, error: null });

    try {
      const meeting = await meetingService.createMeeting(payload);
      set((state) => ({
        meetings: [meeting, ...state.meetings.filter((item) => item.id !== meeting.id)],
        activeMeeting: meeting,
        isCreating: false,
        hasLoaded: true,
      }));
      return meeting;
    } catch (error) {
      set({ isCreating: false });
      throw error;
    }
  },

  updateMeeting: (meeting) => {
    set((state) => ({
      meetings: state.meetings.map((item) => (item.id === meeting.id ? meeting : item)),
      activeMeeting: state.activeMeeting?.id === meeting.id ? meeting : state.activeMeeting,
    }));
  },

  applySummary: (meetingId, notes) => {
    set((state) => {
      const update = (meeting: Meeting): Meeting =>
        meeting.id === meetingId
          ? {
              ...meeting,
              notes,
              status: "completed",
            }
          : meeting;

      return {
        meetings: state.meetings.map(update),
        activeMeeting: state.activeMeeting ? update(state.activeMeeting) : null,
      };
    });
  },

  shareMeeting: async (meetingId) => {
    set({ isSharing: true, error: null });

    try {
      const response = await meetingService.shareMeeting(meetingId);
      set({ isSharing: false });
      return response;
    } catch (error) {
      set({ isSharing: false });
      throw error;
    }
  },

  deleteMeeting: async (meetingId) => {
    set({ deletingMeetingId: meetingId, error: null });
    try {
      await meetingService.deleteMeeting(meetingId);
      set((state) => ({
        meetings: state.meetings.filter((meeting) => meeting.id !== meetingId),
        activeMeeting: state.activeMeeting?.id === meetingId ? null : state.activeMeeting,
        deletingMeetingId: null,
      }));
    } catch (error) {
      set({ deletingMeetingId: null, error: getErrorMessage(error) });
      throw error;
    }
  },

  clearError: () => set({ error: null }),

  clearActiveMeeting: () => set({ activeMeeting: null }),
}));
