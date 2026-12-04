import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ApiError,
  Meeting,
  MeetingErrorPayload,
  MeetingStatusPayload,
} from "@meetbrief/shared";
import { getErrorMessage } from "../lib/api";
import {
  AUDIO_CHUNK_INTERVAL_MS,
  AUDIO_MIME_TYPE,
  assertAudioCaptureSupport,
  getCaptureErrorMessage,
  requestAudioStream,
  SAMPLE_RATE,
  stopMediaStream,
  type RequestedAudio,
} from "../lib/audioCapture";
import { AudioChunkQueue } from "../lib/audioChunkQueue";
import { PcmRecorder } from "../lib/pcmRecorder";
import {
  connectSocket,
  disconnectSocket,
  getSocket,
  subscribeToServerEvent,
  type MeetBriefSocket,
} from "../lib/socket";
import { meetingService } from "../services/meetingService";
import { useMeetingStore } from "../stores/meetingStore";
import { useRecordingStore } from "../stores/recordingStore";

export type LiveSocketState =
  | "idle"
  | "connecting"
  | "connected"
  | "disconnected"
  | "error";

const READY_TIMEOUT_MS = 20_000;
const SOCKET_CONNECT_TIMEOUT_MS = 10_000;

const SERVER_ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED:
    "Your workspace session is no longer valid. Refresh the page and start a new recording.",
  MEETING_NOT_FOUND: "This meeting is no longer available.",
  INVALID_AUDIO: "The transcription service could not read the browser audio format.",
  INVALID_SEQUENCE: "Audio chunks arrived out of order, so the recording was stopped safely.",
  STT_CONNECTION_FAILED:
    "The live transcription provider could not be reached. Check the server configuration and try again.",
  STT_FINALIZATION_FAILED:
    "The live transcript could not be finalized, so notes were not generated.",
  EMPTY_TRANSCRIPT: "No speech was detected, so notes were not generated.",
  SUMMARY_FAILED: "The transcript was saved, but notes could not be generated.",
  INVALID_STATE: "The recording session was not in a valid state. Start a new meeting.",
};

interface CaptureSession {
  meetingId: string;
  socket: MeetBriefSocket;
  stream: MediaStream | null;
  videoTrack: MediaStreamTrack | null;
  pcmRecorder: PcmRecorder | null;
  queue: AudioChunkQueue | null;
  unsubscribers: Array<() => void>;
  trackAbort: AbortController | null;
  connectAbort: AbortController | null;
  timerId: number | null;
  startedAt: number;
  serverReady: boolean;
  readySettled: boolean;
  resolveReady: () => void;
  rejectReady: (error: Error) => void;
  stopping: boolean;
  stopPromise: Promise<void> | null;
  finished: boolean;
}

const cleanupMedia = (session: CaptureSession): void => {
  if (session.timerId !== null) {
    window.clearInterval(session.timerId);
    session.timerId = null;
  }

  session.trackAbort?.abort();
  session.trackAbort = null;

  session.pcmRecorder?.cleanup();
  session.pcmRecorder = null;

  stopMediaStream(session.stream);
  session.stream = null;
  session.videoTrack = null;
  session.queue = null;
};

const cleanupSocket = (session: CaptureSession): void => {
  for (const unsubscribe of session.unsubscribers) {
    try {
      unsubscribe();
    } catch {
      // Listener removal is best effort during teardown.
    }
  }
  session.unsubscribers = [];
};

const waitForSocketConnection = (
  socket: MeetBriefSocket,
  signal: AbortSignal,
): Promise<void> => {
  if (socket.connected) {
    return Promise.resolve();
  }

  if (signal.aborted) {
    return Promise.reject(new Error("Capture cancelled."));
  }

  return new Promise((resolve, reject) => {
    let timeoutId = 0;

    const cleanup = (): void => {
      window.clearTimeout(timeoutId);
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      signal.removeEventListener("abort", handleAbort);
    };

    const handleConnect = (): void => {
      cleanup();
      resolve();
    };

    const handleConnectError = (): void => {
      cleanup();
      reject(
        new Error(
          "Could not connect to the live transcription service. Check that the backend is running and try again.",
        ),
      );
    };

    const handleAbort = (): void => {
      cleanup();
      reject(new Error("Capture cancelled."));
    };

    timeoutId = window.setTimeout(() => {
      cleanup();
      reject(
        new Error(
          "Timed out connecting to the live transcription service. Check your connection and try again.",
        ),
      );
    }, SOCKET_CONNECT_TIMEOUT_MS);

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    signal.addEventListener("abort", handleAbort, { once: true });
    connectSocket();
  });
};

const serverErrorMessage = (error: ApiError | MeetingErrorPayload): string =>
  SERVER_ERROR_MESSAGES[error.code] ?? error.message;

export const useLiveCapture = (): {
  socketState: LiveSocketState;
  startCapture: (meeting: Meeting) => Promise<void>;
  stopCapture: () => Promise<void>;
  resetConnection: () => void;
} => {
  const [socketState, setSocketState] = useState<LiveSocketState>("idle");
  const sessionRef = useRef<CaptureSession | null>(null);
  const disposedRef = useRef(false);

  const resetConnection = useCallback((): void => {
    setSocketState("idle");
  }, []);

  const failSession = useCallback(
    (
      session: CaptureSession,
      message: string,
      options: { markMeetingFailed?: boolean; disconnect?: boolean } = {},
    ): void => {
      if (session.finished) {
        return;
      }

      session.finished = true;
      session.stopping = true;

      if (!session.readySettled) {
        session.readySettled = true;
        session.rejectReady(new Error(message));
      }

      if (session.serverReady && session.socket.connected) {
        try {
          session.socket.emit("meeting:stop", {
            meetingId: session.meetingId,
            lastSequence: session.queue?.lastSequence ?? -1,
          });
        } catch {
          // The socket is already unusable; cleanup continues below.
        }
      }

      session.connectAbort?.abort();
      session.connectAbort = null;
      cleanupMedia(session);
      cleanupSocket(session);

      if (sessionRef.current === session) {
        sessionRef.current = null;
      }

      if (!disposedRef.current) {
        useRecordingStore.getState().setError(message);

        if (options.markMeetingFailed) {
          const active = useMeetingStore.getState().activeMeeting;
          if (active?.id === session.meetingId) {
            useMeetingStore.getState().updateMeeting({ ...active, status: "failed" });
          }
        }

        setSocketState(options.disconnect === false ? "disconnected" : "error");
      }

      if (options.disconnect) {
        disconnectSocket();
      }
    },
    [],
  );

  const stopCapture = useCallback((): Promise<void> => {
    const session = sessionRef.current;
    if (!session) {
      return Promise.resolve();
    }

    if (session.stopPromise) {
      return session.stopPromise;
    }

    session.stopPromise = (async (): Promise<void> => {
      if (session.finished) {
        return;
      }

      session.stopping = true;
      if (!disposedRef.current) {
        useRecordingStore.getState().setElapsedMs(performance.now() - session.startedAt);
        useRecordingStore.getState().setPhase("stopping");
      }

      try {
        if (session.pcmRecorder) {
          await session.pcmRecorder.stop();
        }
        await session.queue?.flush();
      } catch (error) {
        failSession(session, getErrorMessage(error), { disconnect: true });
        return;
      }

      if (session.finished) {
        return;
      }

      const lastSequence = session.queue?.lastSequence ?? -1;
      cleanupMedia(session);

      if (!session.socket.connected) {
        failSession(
          session,
          "The connection to the live transcription service was lost before the final audio was sent. Try again.",
          { disconnect: false },
        );
        return;
      }

      try {
        session.socket.emit(
          "meeting:stop",
          { meetingId: session.meetingId, lastSequence },
          (result) => {
            if (!result.success) {
              failSession(session, serverErrorMessage(result.error), {
                markMeetingFailed: true,
                disconnect: true,
              });
            }
          },
        );
      } catch (error) {
        failSession(session, getErrorMessage(error), { disconnect: true });
        return;
      }

      if (session.finished) {
        return;
      }

      if (!disposedRef.current) {
        useRecordingStore.getState().setPhase("processing");

        const active = useMeetingStore.getState().activeMeeting;
        if (active?.id === session.meetingId && active.status !== "completed") {
          useMeetingStore.getState().updateMeeting({ ...active, status: "processing" });
        }
      }

      session.stopping = false;
    })();

    return session.stopPromise;
  }, [failSession]);

  const abortCapture = useCallback((): void => {
    const session = sessionRef.current;

    if (!session) {
      disconnectSocket();
      return;
    }

    const phase = useRecordingStore.getState().phase;
    const dispose = (): void => {
      const active = sessionRef.current;
      if (active) {
        active.connectAbort?.abort();
        active.connectAbort = null;
        cleanupMedia(active);
        cleanupSocket(active);
        active.finished = true;
        if (sessionRef.current === active) {
          sessionRef.current = null;
        }
      }
      disconnectSocket();
    };

    if (phase === "recording") {
      void stopCapture().finally(dispose);
      return;
    }

    if (phase === "stopping" && session.stopPromise) {
      void session.stopPromise.finally(dispose);
      return;
    }

    if (!session.readySettled) {
      session.readySettled = true;
      session.rejectReady(new Error("Capture cancelled."));
    }

    dispose();
  }, [stopCapture]);

  const startCapture = useCallback(
    async (meeting: Meeting): Promise<void> => {
      if (sessionRef.current || meeting.status !== "created") {
        return;
      }

      try {
        assertAudioCaptureSupport(meeting.source);
      } catch (error) {
        useRecordingStore.getState().setError(getErrorMessage(error));
        setSocketState("idle");
        return;
      }

      useRecordingStore.getState().prepare(meeting.id, meeting.source);
      setSocketState("connecting");

      let requested: RequestedAudio;
      try {
        requested = await requestAudioStream(meeting.source);
      } catch (error) {
        if (!disposedRef.current) {
          useRecordingStore.getState().setError(getCaptureErrorMessage(error, meeting.source));
          setSocketState("idle");
        }
        return;
      }

      if (disposedRef.current) {
        stopMediaStream(requested.stream);
        return;
      }

      const audioStream = new MediaStream(requested.stream.getAudioTracks());

      const socket = getSocket();
      const session: CaptureSession = {
        meetingId: meeting.id,
        socket,
        stream: requested.stream,
        videoTrack: requested.videoTrack,
        pcmRecorder: null,
        queue: null,
        unsubscribers: [],
        trackAbort: null,
        connectAbort: null,
        timerId: null,
        startedAt: 0,
        serverReady: false,
        readySettled: false,
        resolveReady: () => {},
        rejectReady: () => {},
        stopping: false,
        stopPromise: null,
        finished: false,
      };
      sessionRef.current = session;

      const queue = new AudioChunkQueue(meeting.id, (payload) => {
        if (!socket.connected) {
          throw new Error(
            "The connection to the live transcription service was lost while sending audio.",
          );
        }
        socket.emit("audio:chunk", payload);
      });
      session.queue = queue;

      const pcmRecorder = new PcmRecorder(
        audioStream,
        (buffer) => {
          if (session.finished || session.stopping || buffer.byteLength === 0) {
            return;
          }
          try {
            queue.enqueue({
              size: buffer.byteLength,
              arrayBuffer: async () => buffer,
            });
          } catch (error) {
            failSession(session, getErrorMessage(error), { disconnect: true });
          }
        },
        (error) => {
          failSession(session, getErrorMessage(error), { disconnect: true });
        },
      );
      session.pcmRecorder = pcmRecorder;

      const trackAbort = new AbortController();
      session.trackAbort = trackAbort;
      const handleTrackEnded = (): void => {
        if (session.finished || session.stopping) {
          return;
        }
        failSession(
          session,
          "Audio capture ended. The microphone or shared browser tab stopped sending audio.",
          { disconnect: true },
        );
      };

      for (const track of requested.stream.getTracks()) {
        track.addEventListener("ended", handleTrackEnded, { signal: trackAbort.signal });
      }

      const handleConnect = (): void => {
        if (!session.finished && !disposedRef.current) {
          setSocketState("connected");
        }
      };

      const handleDisconnect = (): void => {
        if (session.finished) {
          return;
        }

        const phase = useRecordingStore.getState().phase;
        if (phase === "processing") {
          cleanupMedia(session);
          cleanupSocket(session);
          session.finished = true;
          if (sessionRef.current === session) {
            sessionRef.current = null;
          }
          if (!disposedRef.current) {
            useRecordingStore
              .getState()
              .setError(
                "The connection was lost while notes were being generated. Refresh to check whether they were saved.",
              );
            useRecordingStore.getState().setPhase("processing");
            setSocketState("disconnected");
          }
          disconnectSocket();
          return;
        }

        failSession(
          session,
          "The connection to the live transcription service was lost. Recording has stopped.",
          { disconnect: false },
        );
        if (!disposedRef.current) {
          setSocketState("disconnected");
        }
        disconnectSocket();
      };

      const handleConnectError = (): void => {
        if (!session.finished && !session.serverReady && !disposedRef.current) {
          setSocketState("error");
        }
      };

      socket.on("connect", handleConnect);
      socket.on("disconnect", handleDisconnect);
      socket.on("connect_error", handleConnectError);
      session.unsubscribers.push(
        () => socket.off("connect", handleConnect),
        () => socket.off("disconnect", handleDisconnect),
        () => socket.off("connect_error", handleConnectError),
      );

      try {
        await meetingService.ensureWorkspaceSession();
      } catch (error) {
        failSession(session, getErrorMessage(error), { disconnect: true });
        return;
      }

      const connectAbort = new AbortController();
      session.connectAbort = connectAbort;

      try {
        await waitForSocketConnection(socket, connectAbort.signal);
        session.connectAbort = null;
      } catch (error) {
        failSession(session, getErrorMessage(error), { disconnect: true });
        return;
      }

      if (session.finished) {
        return;
      }

      if (disposedRef.current) {
        cleanupMedia(session);
        cleanupSocket(session);
        session.finished = true;
        if (sessionRef.current === session) {
          sessionRef.current = null;
        }
        disconnectSocket();
        return;
      }

      setSocketState("connected");

      const readyPromise = new Promise<void>((resolve, reject) => {
        let timeoutId = 0;

        const clearReadyTimeout = (): void => {
          window.clearTimeout(timeoutId);
        };

        timeoutId = window.setTimeout(() => {
          if (session.readySettled) {
            return;
          }
          session.readySettled = true;
          reject(
            new Error(
              "The live transcription service did not become ready in time. Try again.",
            ),
          );
        }, READY_TIMEOUT_MS);

        session.resolveReady = () => {
          clearReadyTimeout();
          resolve();
        };
        session.rejectReady = (error) => {
          clearReadyTimeout();
          reject(error);
        };
      });
      void readyPromise.catch(() => undefined);

      session.unsubscribers.push(
        subscribeToServerEvent("meeting:ready", (payload) => {
          if (payload.meetingId !== meeting.id || session.finished) {
            return;
          }
          session.serverReady = true;
          if (!session.readySettled) {
            session.readySettled = true;
            session.resolveReady();
          }
        }),
        subscribeToServerEvent("meeting:error", (payload) => {
          if (
            (payload.meetingId && payload.meetingId !== meeting.id) ||
            session.finished
          ) {
            return;
          }
          failSession(session, serverErrorMessage(payload), {
            markMeetingFailed: true,
            disconnect: true,
          });
        }),
        subscribeToServerEvent("transcript:update", (segment) => {
          if (segment.meetingId !== meeting.id || session.finished) {
            return;
          }
          if (segment.isFinal) {
            useRecordingStore.getState().upsertSegment(segment);
          } else {
            useRecordingStore.getState().setInterim(segment);
          }
        }),
        subscribeToServerEvent("transcript:clearInterim", (payload) => {
          if (payload.meetingId !== meeting.id || session.finished) {
            return;
          }
          useRecordingStore.getState().clearInterim(payload.meetingId);
        }),
        subscribeToServerEvent("meeting:status", (payload: MeetingStatusPayload) => {
          if (payload.meetingId !== meeting.id || session.finished) {
            return;
          }

          const active = useMeetingStore.getState().activeMeeting;
          if (active?.id === meeting.id) {
            useMeetingStore.getState().updateMeeting({
              ...active,
              status: payload.status,
            });
          }

          if (payload.status === "processing") {
            session.stopping = true;
            useRecordingStore.getState().setPhase("processing");
            cleanupMedia(session);
            return;
          }

          if (payload.status === "completed") {
            void meetingService
              .getMeeting(meeting.id)
              .then((fresh) => {
                if (session.finished) {
                  return;
                }
                useMeetingStore.getState().updateMeeting(fresh);
                if (fresh.notes) {
                  useRecordingStore.getState().setPhase("completed");
                  cleanupMedia(session);
                  cleanupSocket(session);
                  session.finished = true;
                  if (sessionRef.current === session) {
                    sessionRef.current = null;
                  }
                  disconnectSocket();
                  if (!disposedRef.current) {
                    setSocketState("idle");
                  }
                } else if (!disposedRef.current) {
                  useRecordingStore
                    .getState()
                    .setError(
                      "The meeting finished, but no notes were returned. Refresh the page to check again.",
                    );
                  useRecordingStore.getState().setPhase("processing");
                }
              })
              .catch(() => {
                if (!session.finished && !disposedRef.current) {
                  useRecordingStore
                    .getState()
                    .setError(
                      "The meeting finished, but its notes could not be loaded yet. Refresh the page to check again.",
                    );
                  useRecordingStore.getState().setPhase("processing");
                }
              });
            return;
          }

          if (payload.status === "failed") {
            failSession(
              session,
              "The recording could not be processed. No notes were generated.",
              { markMeetingFailed: true, disconnect: true },
            );
          }
        }),
        subscribeToServerEvent("summary:ready", (payload) => {
          if (payload.meetingId !== meeting.id || session.finished) {
            return;
          }

          useMeetingStore.getState().applySummary(payload.meetingId, payload.notes);
          useRecordingStore.getState().setPhase("completed");
          cleanupMedia(session);
          cleanupSocket(session);
          session.finished = true;
          if (sessionRef.current === session) {
            sessionRef.current = null;
          }
          disconnectSocket();
          if (!disposedRef.current) {
            setSocketState("idle");
          }
        }),
      );

      try {
        socket.emit(
          "meeting:start",
          {
            meetingId: meeting.id,
            audioMimeType: AUDIO_MIME_TYPE,
            sampleRate: SAMPLE_RATE,
            channels: 1,
          },
          (result) => {
            if (!result.success && !session.finished) {
              failSession(session, serverErrorMessage(result.error), {
                markMeetingFailed: true,
                disconnect: true,
              });
            }
          },
        );
      } catch (error) {
        failSession(session, getErrorMessage(error), { disconnect: true });
        return;
      }

      try {
        await readyPromise;
      } catch (error) {
        if (!session.finished && !disposedRef.current) {
          failSession(session, getErrorMessage(error), { disconnect: true });
        }
        return;
      }

      if (session.finished) {
        return;
      }

      if (disposedRef.current) {
        cleanupMedia(session);
        cleanupSocket(session);
        session.finished = true;
        if (sessionRef.current === session) {
          sessionRef.current = null;
        }
        disconnectSocket();
        return;
      }

      try {
        await pcmRecorder.start();
      } catch (error) {
        failSession(session, getErrorMessage(error), { disconnect: true });
        return;
      }

      session.startedAt = performance.now();
      useRecordingStore.getState().begin(meeting.id, meeting.source);

      const active = useMeetingStore.getState().activeMeeting;
      if (active?.id === meeting.id) {
        useMeetingStore.getState().updateMeeting({ ...active, status: "recording" });
      }

      session.timerId = window.setInterval(() => {
        if (!session.finished && !session.stopping) {
          useRecordingStore
            .getState()
            .setElapsedMs(performance.now() - session.startedAt);
        }
      }, AUDIO_CHUNK_INTERVAL_MS);

      if (!disposedRef.current) {
        setSocketState("connected");
      }
    },
    [failSession],
  );

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      abortCapture();
    };
  }, [abortCapture]);

  return { socketState, startCapture, stopCapture, resetConnection };
};
