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

      return {
        segments,
        interim: segment.isFinal && state.interim?.id === segment.id ? null : state.interim,
      };
    }),

  setInterim: (interim) =>
    set({
      interim: interim && interim.text.trim().length > 0 ? interim : null,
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
