import { useCallback, useEffect } from "react";
import type { Meeting } from "@meetbrief/shared";
import { getErrorMessage } from "../lib/api";
import { meetingService } from "../services/meetingService";
import { useMeetingStore } from "../stores/meetingStore";
import { useRecordingStore } from "../stores/recordingStore";
import { USE_MOCK_DATA } from "./config";
import { mockGeneratedNotes, mockLiveScript } from "./data";

const createId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `preview-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

interface RecordingPreview {
  canRecord: boolean;
  start: (meeting: Meeting) => void;
  stop: () => Promise<Meeting | null>;
}

/**
 * Temporary B1 recording preview. It drives the transcript UI with typed
 * TranscriptSegment fixtures. No microphone or tab audio is requested.
 */
export const useRecordingPreview = (): RecordingPreview => {
  const phase = useRecordingStore((state) => state.phase);
  const meetingId = useRecordingStore((state) => state.meetingId);

  useEffect(() => {
    if (!USE_MOCK_DATA || phase !== "recording" || !meetingId) {
      return;
    }

    let disposed = false;
    const timeouts = new Set<number>();
    const startedAt = Date.now() - useRecordingStore.getState().elapsedMs;

    const schedule = (callback: () => void, delay: number): void => {
      const timeoutId = window.setTimeout(() => {
        timeouts.delete(timeoutId);
        if (!disposed) {
          callback();
        }
      }, delay);
      timeouts.add(timeoutId);
    };

    const timerId = window.setInterval(() => {
      if (!disposed) {
        useRecordingStore.getState().setElapsedMs(Date.now() - startedAt);
      }
    }, 250);

    let lineIndex = 0;

    const runLine = (): void => {
      if (disposed) {
        return;
      }

      if (lineIndex >= mockLiveScript.length) {
        useRecordingStore.getState().setInterim(null);
        return;
      }

      const line = mockLiveScript[lineIndex];
      const id = createId();
      const startTime = Date.now() - startedAt;
      const words = line.text.split(" ");
      let wordCount = 1;

      const paint = (): void => {
        if (disposed) {
          return;
        }

        useRecordingStore.getState().setInterim({
          id,
          meetingId,
          speaker: line.speaker,
          text: words.slice(0, wordCount).join(" "),
          startTime,
          endTime: Math.max(startTime + 500, Date.now() - startedAt),
          isFinal: false,
        });

        if (wordCount < words.length) {
          wordCount += 1;
          schedule(paint, 170);
          return;
        }

        schedule(() => {
          if (disposed) {
            return;
          }

          useRecordingStore.getState().upsertSegment({
            id,
            meetingId,
            speaker: line.speaker,
            text: line.text,
            startTime,
            endTime: Math.max(startTime + 1000, Date.now() - startedAt),
            isFinal: true,
          });

          lineIndex += 1;
          schedule(runLine, 420);
        }, 900);
      };

      paint();
    };

    schedule(runLine, 300);

    return () => {
      disposed = true;
      window.clearInterval(timerId);
      timeouts.forEach((timeoutId) => window.clearTimeout(timeoutId));
      timeouts.clear();
    };
  }, [phase, meetingId]);

  const start = useCallback((meeting: Meeting) => {
    if (!USE_MOCK_DATA) {
      return;
    }

    useRecordingStore.getState().begin(meeting.id, meeting.source);
    useMeetingStore.getState().updateMeeting({ ...meeting, status: "recording" });
  }, []);

  const stop = useCallback(async (): Promise<Meeting | null> => {
    const state = useRecordingStore.getState();
    const activeMeetingId = state.meetingId;
    if (state.phase !== "recording" || !activeMeetingId) {
      return null;
    }

    const pending = state.interim;
    const scriptLine =
      pending && pending.text.trim().length > 0
        ? mockLiveScript.find(
            (line) =>
              line.speaker === pending.speaker &&
              line.text.startsWith(pending.text.trimEnd()),
          )
        : undefined;

    if (pending && scriptLine) {
      state.upsertSegment({
        ...pending,
        text: scriptLine.text,
        endTime: Math.max(pending.endTime, state.elapsedMs),
        isFinal: true,
      });
    } else {
      state.finalizeInterim();
    }

    const snapshot = useRecordingStore.getState();
    snapshot.setPhase("processing");

    if (!USE_MOCK_DATA) {
      return null;
    }

    try {
      const completed = await meetingService.completeMockMeeting(activeMeetingId, {
        notes: mockGeneratedNotes,
        transcript: snapshot.segments,
        durationMs: snapshot.elapsedMs,
      });

      useMeetingStore.getState().updateMeeting(completed);
      useRecordingStore.getState().setPhase("completed");
      return completed;
    } catch (error) {
      useRecordingStore.getState().setError(getErrorMessage(error));
      return null;
    }
  }, []);

  return { canRecord: USE_MOCK_DATA, start, stop };
};
