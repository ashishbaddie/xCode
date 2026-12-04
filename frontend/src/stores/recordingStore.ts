import { create } from "zustand";
import type { AudioSource, TranscriptSegment } from "@meetbrief/shared";

export type RecordingPhase =
  | "idle"
  | "starting"
  | "recording"
  | "stopping"
  | "processing"
  | "completed"
  | "error";

interface RecordingStore {
  phase: RecordingPhase;
  meetingId: string | null;
  source: AudioSource | null;
  elapsedMs: number;
  segments: TranscriptSegment[];
  interim: TranscriptSegment | null;
  error: string | null;
  prepare: (meetingId: string, source: AudioSource) => void;
  begin: (meetingId: string, source: AudioSource) => void;
  setElapsedMs: (elapsedMs: number) => void;
  upsertSegment: (segment: TranscriptSegment) => void;
  setInterim: (segment: TranscriptSegment | null) => void;
  clearInterim: (meetingId?: string) => void;
  finalizeInterim: () => void;
  setPhase: (phase: RecordingPhase) => void;
  setError: (message: string | null) => void;
  reset: () => void;
}

export const useRecordingStore = create<RecordingStore>((set, get) => ({
  phase: "idle",
  meetingId: null,
  source: null,
  elapsedMs: 0,
  segments: [],
  interim: null,
  error: null,

  prepare: (meetingId, source) =>
    set({
      phase: "starting",
      meetingId,
      source,
      elapsedMs: 0,
      segments: [],
      interim: null,
      error: null,
    }),

  begin: (meetingId, source) =>
    set({
      phase: "recording",
      meetingId,
      source,
      elapsedMs: 0,
      segments: [],
      interim: null,
      error: null,
    }),

  setElapsedMs: (elapsedMs) => set({ elapsedMs: Math.max(0, elapsedMs) }),

  upsertSegment: (segment) =>
    set((state) => {
      const exists = state.segments.some((item) => item.id === segment.id);
      const segments = exists
        ? state.segments.map((item) => (item.id === segment.id ? segment : item))
        : [...state.segments, segment];

      segments.sort((left, right) => {
        if (left.startTime !== right.startTime) {
          return left.startTime - right.startTime;
        }
        return left.endTime - right.endTime;
      });

      const activeInterim = state.interim;
      const interimMatchesFinal =
        activeInterim &&
        activeInterim.meetingId === segment.meetingId &&
        (activeInterim.id === segment.id ||
          (activeInterim.speaker === segment.speaker &&
            activeInterim.startTime === segment.startTime));

      return {
        segments,
        interim: segment.isFinal && interimMatchesFinal ? null : activeInterim,
      };
    }),

  setInterim: (interim) =>
    set((state) => {
      if (!interim || interim.text.trim().length === 0) {
        return { interim: null };
      }

      // A late interim update must never replace a finalized segment.
      if (state.segments.some((segment) => segment.id === interim.id)) {
        return state.interim?.id === interim.id ? { interim: null } : {};
      }

      // Keep one stable identity for the active turn even if the provider
      // sends a different hypothesis id for a later interim update.
      const sameTurn =
        state.interim &&
        state.interim.meetingId === interim.meetingId &&
        state.interim.speaker === interim.speaker &&
        state.interim.startTime === interim.startTime;

      return {
        interim: sameTurn ? { ...interim, id: state.interim!.id, isFinal: false } : interim,
      };
    }),

  clearInterim: (meetingId) =>
    set((state) => {
      if (meetingId && state.meetingId !== meetingId) {
        return {};
      }
      return { interim: null };
    }),

  finalizeInterim: () => {
    const state = get();
    if (!state.interim) {
      return;
    }

    state.upsertSegment({
      ...state.interim,
      endTime: Math.max(state.interim.endTime, state.elapsedMs, state.interim.startTime),
      isFinal: true,
    });
  },

  setPhase: (phase) => set({ phase }),

  setError: (message) => set({ error: message, phase: message ? "error" : get().phase }),

  reset: () =>
    set({
      phase: "idle",
      meetingId: null,
      source: null,
      elapsedMs: 0,
      segments: [],
      interim: null,
      error: null,
    }),
}));
