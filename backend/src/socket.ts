import { randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import type { Prisma, PrismaClient } from "@prisma/client";
import { Server, type DefaultEventsMap, type Socket } from "socket.io";
import type {
  Ack,
  AudioChunkPayload,
  ClientToServerEvents,
  MeetingErrorPayload,
  MeetingNotes,
  MeetingStartPayload,
  MeetingStopPayload,
  ServerToClientEvents,
  TranscriptSegment,
} from "@meetbrief/shared";
import { ERROR_CODES } from "./http/errors.js";
import { parseCookies } from "./lib/cookies.js";
import { findWorkspaceByToken, SESSION_COOKIE_NAME } from "./services/workspaces.js";
import { toTranscriptDto } from "./services/meetings.js";
import {
  AssemblyAIStream,
  SttError,
  type AssemblyAIBeginMessage,
  type AssemblyAITurnMessage,
} from "./stt/assemblyai.js";
import {
  buildFinalSegments,
  buildInterimSegment,
  maxSegmentEndTime,
  segmentFingerprint,
} from "./stt/transcript.js";

export interface SocketData {
  workspaceId?: string;
}

type MeetingSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

/** One accepted meeting recording. There is at most one per socket and meeting. */
interface MeetingSession {
  meetingId: string;
  workspaceId: string;
  title: string;
  socket: MeetingSocket;
  provider: AssemblyAIStream;

  nextSequence: number;
  lastReceivedSequence: number;
  pendingChunks: number;
  sendChain: Promise<void>;
  sendError: unknown;

  writeChain: Promise<void>;
  writeError: unknown;

  lastAudioEndMs: number;
  interim: TranscriptSegment | null;
  finalFingerprints: Map<string, string>;
  finalTurnLogCount: number;

  stopping: boolean;
  finished: boolean;
}

export interface SummarizationInput {
  meetingId: string;
  workspaceId: string;
  title: string;
  durationMs: number;
  transcript: TranscriptSegment[];
}

/**
 * Stage A3 integration point. A3 supplies the LLM-backed implementation; the
 * socket layer already owns transcript finalization, persistence, status
 * transitions and `summary:ready` delivery.
 */
export type SummarizationHandler = (input: SummarizationInput) => Promise<MeetingNotes>;

export interface SocketServerOptions {
  /** Server-side provider credential. Never forwarded to clients. */
  assemblyAiApiKey?: string;
  /** Optional Stage A3 summarization hook. */
  summarizeTranscript?: SummarizationHandler;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MAX_CHUNK_BYTES = 1_048_576;
const MAX_PENDING_CHUNKS = 200;

const ackAccepted = (ack?: Ack): void => {
  if (typeof ack === "function") {
    ack({ success: true, data: { accepted: true } });
  }
};

const ackFailure = (ack: Ack | undefined, code: string, message: string): void => {
  if (typeof ack === "function") {
    ack({ success: false, error: { code, message } });
  }
};

const emitError = (
  socket: MeetingSocket,
  code: string,
  message: string,
  meetingId?: string,
): void => {
  if (!socket.connected) {
    return;
  }
  const payload: MeetingErrorPayload = { code, message };
  if (meetingId) {
    payload.meetingId = meetingId;
  }
  socket.emit("meeting:error", payload);
};

const toAudioBuffer = (chunk: unknown): Buffer | null => {
  if (Buffer.isBuffer(chunk)) {
    return chunk;
  }
  if (chunk instanceof ArrayBuffer) {
    return Buffer.from(chunk);
  }
  if (ArrayBuffer.isView(chunk)) {
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }
  return null;
};

const connectionFailureMessage = (): string => "Could not connect to the speech provider.";

const finalizationFailureMessage = (): string =>
  "The speech provider did not return the complete final transcript.";

export const createSocketServer = (
  httpServer: HttpServer,
  prisma: PrismaClient,
  options: SocketServerOptions = {},
): Server<ClientToServerEvents, ServerToClientEvents> => {
  // Same-origin deployment: no CORS needed. In development, Vite proxies
  // /api and /socket.io (including WebSocket upgrades) to this server.
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    serveClient: false,
  });

  const sessionsBySocket = new Map<string, MeetingSession>();
  const sessionsByMeeting = new Map<string, MeetingSession>();

  const disposeSession = (session: MeetingSession): void => {
    if (sessionsBySocket.get(session.socket.id) === session) {
      sessionsBySocket.delete(session.socket.id);
    }
    if (sessionsByMeeting.get(session.meetingId) === session) {
      sessionsByMeeting.delete(session.meetingId);
    }
    session.provider.close();
  };

  const failSession = async (
    session: MeetingSession,
    code: string,
    message: string,
    emitToClient = true,
  ): Promise<void> => {
    if (session.finished) {
      return;
    }
    session.finished = true;
    session.stopping = true;
    disposeSession(session);

    try {
      await prisma.meeting.updateMany({
        where: {
          id: session.meetingId,
          workspaceId: session.workspaceId,
          status: { in: ["recording", "processing"] },
        },
        data: { status: "failed" },
      });
    } catch (error) {
      console.error("[stt] could not mark meeting failed", error);
    }

    if (emitToClient) {
      emitError(session.socket, code, message, session.meetingId);
      if (session.socket.connected) {
        session.socket.emit("meeting:status", {
          meetingId: session.meetingId,
          status: "failed",
        });
      }
    }
  };

  const enqueueFinalWrite = (session: MeetingSession, segment: TranscriptSegment): void => {
    session.writeChain = session.writeChain
      .then(async () => {
        await prisma.transcriptSegment.upsert({
          where: { id: segment.id },
          create: {
            id: segment.id,
            meetingId: segment.meetingId,
            speaker: segment.speaker,
            text: segment.text,
            startTime: segment.startTime,
            endTime: segment.endTime,
            isFinal: true,
          },
          update: {
            speaker: segment.speaker,
            text: segment.text,
            startTime: segment.startTime,
            endTime: segment.endTime,
            isFinal: true,
          },
        });
      })
      .catch((error: unknown) => {
        if (!session.writeError) {
          session.writeError = error;
        }
      });
  };

  const handleProviderTurn = (
    session: MeetingSession,
    message: AssemblyAITurnMessage,
  ): void => {
    if (session.finished) {
      return;
    }

    if (message.end_of_turn !== true) {
      // Interims are never persisted and are not useful once stopping.
      if (session.stopping) {
        return;
      }

      const interimId =
        typeof message.turn_order === "number"
          ? `int_${session.meetingId}_${message.turn_order}`
          : (session.interim?.id ?? `int_${randomUUID()}`);
      const interim = buildInterimSegment(session.meetingId, message, interimId);

      if (!interim) {
        if (session.interim) {
          session.interim = null;
          session.socket.emit("transcript:clearInterim", { meetingId: session.meetingId });
        }
        return;
      }

      if (session.interim && session.interim.id !== interim.id) {
        session.socket.emit("transcript:clearInterim", { meetingId: session.meetingId });
      }
      session.interim = interim;
      session.socket.emit("transcript:update", interim);
      return;
    }

    // A final turn replaces the temporary hypothesis for that utterance.
    if (session.interim) {
      session.interim = null;
      session.socket.emit("transcript:clearInterim", { meetingId: session.meetingId });
    }

    const segments = buildFinalSegments(session.meetingId, message);
    if (session.finalTurnLogCount < 2) {
      session.finalTurnLogCount += 1;
      console.log(
        `[stt] final turn #${session.finalTurnLogCount} meeting=${session.meetingId}`,
        JSON.stringify({ raw: message, normalized: segments }),
      );
    }
    for (const segment of segments) {
      const fingerprint = segmentFingerprint(segment);
      if (session.finalFingerprints.get(segment.id) === fingerprint) {
        continue;
      }
      session.finalFingerprints.set(segment.id, fingerprint);
      session.lastAudioEndMs = Math.max(session.lastAudioEndMs, segment.endTime);
      enqueueFinalWrite(session, segment);
      session.socket.emit("transcript:update", segment);
    }
  };

  /**
   * Latest `lastSequence` frame, provider finalize and persistence all complete
   * before this resolves. A3 summarization is invoked only with saved finals.
   */
  const finalizeAndComplete = async (
    session: MeetingSession,
    emitToClient: boolean,
  ): Promise<void> => {
    if (session.finished) {
      return;
    }

    try {
      await session.sendChain;
      if (session.sendError) {
        throw new SttError(
          "STT_CONNECTION_FAILED",
          "Audio could not be forwarded to the speech provider.",
        );
      }

      await session.provider.finalize();
      await session.writeChain;

      if (session.writeError) {
        throw new Error("Transcript persistence failed.");
      }

      const rows = await prisma.transcriptSegment.findMany({
        where: { meetingId: session.meetingId },
        orderBy: [{ startTime: "asc" }, { id: "asc" }],
      });
      const finalTranscript = rows.map(toTranscriptDto);

      if (finalTranscript.length === 0) {
        await failSession(
          session,
          ERROR_CODES.emptyTranscript,
          "No speech was detected in this meeting.",
          emitToClient,
        );
        return;
      }

      const durationMs = Math.max(session.lastAudioEndMs, maxSegmentEndTime(finalTranscript));
      await prisma.meeting.updateMany({
        where: { id: session.meetingId, workspaceId: session.workspaceId },
        data: { durationMs },
      });

      // No more audio or transcript events can arrive for this session.
      session.finished = true;
      session.stopping = true;
      disposeSession(session);

      if (!options.summarizeTranscript) {
        // Stage A2 boundary: transcript is durable and the meeting is ready for
        // A3 notes generation. Status intentionally stays `processing` rather
        // than pretending notes exist.
        console.log(
          `[stt] transcript ready meeting=${session.meetingId} segments=${finalTranscript.length} (summarization hook not configured)`,
        );
        return;
      }

      try {
        const notes = await options.summarizeTranscript({
          meetingId: session.meetingId,
          workspaceId: session.workspaceId,
          title: session.title,
          durationMs,
          transcript: finalTranscript,
        });

        const updated = await prisma.meeting.updateMany({
          where: { id: session.meetingId, workspaceId: session.workspaceId },
          data: {
            notes: notes as unknown as Prisma.InputJsonValue,
            status: "completed",
          },
        });
        if (updated.count !== 1) {
          throw new Error("Meeting disappeared before notes were saved.");
        }

        if (emitToClient && session.socket.connected) {
          session.socket.emit("summary:ready", {
            meetingId: session.meetingId,
            notes,
          });
          session.socket.emit("meeting:status", {
            meetingId: session.meetingId,
            status: "completed",
          });
        }
      } catch (error) {
        console.error("[stt] summarization failed", error);
        await prisma.meeting
          .updateMany({
            where: { id: session.meetingId, workspaceId: session.workspaceId },
            data: { status: "failed" },
          })
          .catch((updateError: unknown) => {
            console.error("[stt] could not mark summary failure", updateError);
          });

        if (emitToClient && session.socket.connected) {
          emitError(
            session.socket,
            ERROR_CODES.summaryFailed,
            "The meeting notes could not be generated.",
            session.meetingId,
          );
          session.socket.emit("meeting:status", {
            meetingId: session.meetingId,
            status: "failed",
          });
        }
      }
    } catch (error) {
      const code =
        error instanceof SttError ? error.code : ERROR_CODES.internalError;
      const message =
        code === ERROR_CODES.sttConnectionFailed
          ? connectionFailureMessage()
          : code === ERROR_CODES.sttFinalizationFailed
            ? finalizationFailureMessage()
            : "The transcript could not be saved.";

      console.error(
        `[stt] finalization failed meeting=${session.meetingId}`,
        error instanceof Error ? error.message : error,
      );
      await failSession(session, code, message, emitToClient);
    }
  };

  // Resolve the workspace session once per connection. Every product event
  // below rejects when socket.data.workspaceId is unset.
  io.use((socket, next) => {
    const token = parseCookies(socket.request.headers.cookie)[SESSION_COOKIE_NAME];
    if (!token) {
      next();
      return;
    }

    findWorkspaceByToken(prisma, token)
      .then((workspace) => {
        if (workspace) {
          (socket.data as SocketData).workspaceId = workspace.id;
        }
        next();
      })
      .catch((error: unknown) => {
        next(error instanceof Error ? error : new Error("Socket session lookup failed"));
      });
  });

  const startMeeting = async (
    socket: MeetingSocket,
    payload: MeetingStartPayload,
    ack?: Ack,
  ): Promise<void> => {
    const workspaceId = socket.data.workspaceId;
    if (!workspaceId) {
      ackFailure(ack, ERROR_CODES.unauthorized, "A workspace session is required.");
      emitError(socket, ERROR_CODES.unauthorized, "A workspace session is required.");
      return;
    }

    const requestedMeetingId =
      typeof payload?.meetingId === "string" ? payload.meetingId : "";
    if (!UUID_PATTERN.test(requestedMeetingId)) {
      ackFailure(ack, ERROR_CODES.meetingNotFound, "Meeting not found.");
      emitError(socket, ERROR_CODES.meetingNotFound, "Meeting not found.");
      return;
    }

    const audioMimeType =
      typeof payload?.audioMimeType === "string" ? payload.audioMimeType.trim() : "";
    if (
      audioMimeType.length === 0 ||
      audioMimeType.length > 100 ||
      !/^audio\//i.test(audioMimeType)
    ) {
      ackFailure(ack, ERROR_CODES.invalidAudio, "A valid audio MIME type is required.");
      emitError(
        socket,
        ERROR_CODES.invalidAudio,
        "A valid audio MIME type is required.",
        requestedMeetingId,
      );
      return;
    }

    if (sessionsBySocket.has(socket.id) || sessionsByMeeting.has(requestedMeetingId)) {
      ackFailure(ack, ERROR_CODES.invalidState, "A recording is already active for this meeting.");
      emitError(
        socket,
        ERROR_CODES.invalidState,
        "A recording is already active for this meeting.",
        requestedMeetingId,
      );
      return;
    }

    if (!options.assemblyAiApiKey) {
      console.error("[stt] ASSEMBLYAI_API_KEY is not configured");
      ackFailure(
        ack,
        ERROR_CODES.sttConnectionFailed,
        "Speech transcription is not configured.",
      );
      emitError(
        socket,
        ERROR_CODES.sttConnectionFailed,
        "Speech transcription is not configured.",
        requestedMeetingId,
      );
      return;
    }

    const meeting = await prisma.meeting.findFirst({
      where: { id: requestedMeetingId, workspaceId },
      select: { id: true, title: true, status: true },
    });

    if (!meeting) {
      ackFailure(ack, ERROR_CODES.meetingNotFound, "Meeting not found.");
      emitError(socket, ERROR_CODES.meetingNotFound, "Meeting not found.", requestedMeetingId);
      return;
    }

    if (meeting.status !== "created") {
      ackFailure(ack, ERROR_CODES.invalidState, "This meeting is not ready to record.");
      emitError(
        socket,
        ERROR_CODES.invalidState,
        "This meeting is not ready to record.",
        requestedMeetingId,
      );
      return;
    }

    const claimed = await prisma.meeting.updateMany({
      where: { id: meeting.id, workspaceId, status: "created" },
      data: { status: "recording" },
    });
    if (claimed.count !== 1) {
      ackFailure(ack, ERROR_CODES.invalidState, "This meeting is not ready to record.");
      emitError(
        socket,
        ERROR_CODES.invalidState,
        "This meeting is not ready to record.",
        requestedMeetingId,
      );
      return;
    }

    // Acceptance only. Readiness is confirmed later by `meeting:ready`.
    ackAccepted(ack);

    let session: MeetingSession;
    const provider = new AssemblyAIStream(options.assemblyAiApiKey, {
      onBegin: (message: AssemblyAIBeginMessage) => {
        if (session && !session.finished) {
          console.log(
            `[stt] AssemblyAI session began meeting=${session.meetingId} id=${message.id ?? "unknown"}`,
          );
        }
      },
      onTurn: (message) => {
        if (session && !session.finished) {
          handleProviderTurn(session, message);
        }
      },
      onFatal: (error) => {
        if (session && !session.finished) {
          console.error(`[stt] provider failure meeting=${session.meetingId}: ${error.message}`);
          void failSession(
            session,
            ERROR_CODES.sttConnectionFailed,
            connectionFailureMessage(),
          );
        }
      },
    });

    session = {
      meetingId: meeting.id,
      workspaceId,
      title: meeting.title,
      socket,
      provider,
      nextSequence: 0,
      lastReceivedSequence: -1,
      pendingChunks: 0,
      sendChain: Promise.resolve(),
      sendError: null,
      writeChain: Promise.resolve(),
      writeError: null,
      lastAudioEndMs: 0,
      interim: null,
      finalFingerprints: new Map(),
      finalTurnLogCount: 0,
      stopping: false,
      finished: false,
    };

    sessionsBySocket.set(socket.id, session);
    sessionsByMeeting.set(meeting.id, session);

    try {
      await provider.connect();
    } catch (error) {
      if (session.finished) {
        return;
      }
      console.error(
        `[stt] connection failed meeting=${session.meetingId}`,
        error instanceof Error ? error.message : error,
      );
      await failSession(
        session,
        ERROR_CODES.sttConnectionFailed,
        connectionFailureMessage(),
      );
      return;
    }

    if (session.finished) {
      return;
    }

    if (!socket.connected) {
      await failSession(
        session,
        ERROR_CODES.sttConnectionFailed,
        "The recording socket disconnected before the provider was ready.",
        false,
      );
      return;
    }

    socket.emit("meeting:status", {
      meetingId: session.meetingId,
      status: "recording",
    });
    socket.emit("meeting:ready", { meetingId: session.meetingId });
    console.log(
      `[stt] ready meeting=${session.meetingId} socket=${socket.id} mime=${audioMimeType}`,
    );
  };

  const handleAudioChunk = (
    socket: MeetingSocket,
    payload: AudioChunkPayload,
  ): void => {
    const session = sessionsBySocket.get(socket.id);
    if (!session) {
      emitError(socket, ERROR_CODES.invalidState, "No active recording for this socket.");
      return;
    }

    if (socket.data.workspaceId !== session.workspaceId) {
      emitError(socket, ERROR_CODES.unauthorized, "A workspace session is required.");
      return;
    }

    if (session.finished) {
      emitError(socket, ERROR_CODES.invalidState, "This recording has already ended.", session.meetingId);
      return;
    }

    if (session.stopping) {
      emitError(socket, ERROR_CODES.invalidState, "This recording is stopping.", session.meetingId);
      return;
    }

    if (typeof payload !== "object" || payload === null || payload.meetingId !== session.meetingId) {
      emitError(socket, ERROR_CODES.invalidState, "Audio chunk does not match the active meeting.", session.meetingId);
      return;
    }

    const sequence = payload.sequence;
    if (!Number.isInteger(sequence) || sequence < 0) {
      void failSession(
        session,
        ERROR_CODES.invalidSequence,
        "Audio chunk sequence is invalid.",
      );
      return;
    }

    if (sequence !== session.nextSequence) {
      void failSession(
        session,
        ERROR_CODES.invalidSequence,
        `Expected audio chunk ${session.nextSequence}, received ${sequence}.`,
      );
      return;
    }

    const audio = toAudioBuffer(payload.chunk);
    if (!audio || audio.length === 0 || audio.length > MAX_CHUNK_BYTES) {
      void failSession(
        session,
        ERROR_CODES.invalidAudio,
        "Audio chunk must be non-empty audio binary data.",
      );
      return;
    }

    if (session.pendingChunks >= MAX_PENDING_CHUNKS) {
      void failSession(
        session,
        ERROR_CODES.invalidAudio,
        "The audio backlog is too large to forward safely.",
      );
      return;
    }

    session.nextSequence += 1;
    session.lastReceivedSequence = sequence;
    session.pendingChunks += 1;

    // Serialized forwarding: exactly one send is in flight at a time and order
    // is identical to sequence order.
    session.sendChain = session.sendChain.then(() => {
      session.pendingChunks -= 1;
      if (session.finished) {
        return;
      }
      try {
        session.provider.sendAudio(audio);
      } catch (error) {
        session.sendError = error;
        if (!session.stopping) {
          void failSession(
            session,
            ERROR_CODES.sttConnectionFailed,
            connectionFailureMessage(),
          );
        }
      }
    });
  };

  const stopMeeting = async (
    socket: MeetingSocket,
    payload: MeetingStopPayload,
    ack?: Ack,
  ): Promise<void> => {
    const session = sessionsBySocket.get(socket.id);
    if (!session) {
      ackFailure(ack, ERROR_CODES.invalidState, "No active recording for this socket.");
      emitError(socket, ERROR_CODES.invalidState, "No active recording for this socket.");
      return;
    }

    if (socket.data.workspaceId !== session.workspaceId) {
      ackFailure(ack, ERROR_CODES.unauthorized, "A workspace session is required.");
      emitError(socket, ERROR_CODES.unauthorized, "A workspace session is required.");
      return;
    }

    if (!payload || payload.meetingId !== session.meetingId) {
      ackFailure(ack, ERROR_CODES.invalidState, "Stop does not match the active meeting.");
      emitError(
        socket,
        ERROR_CODES.invalidState,
        "Stop does not match the active meeting.",
        session.meetingId,
      );
      return;
    }

    if (!Number.isInteger(payload.lastSequence) || payload.lastSequence < -1) {
      ackFailure(ack, ERROR_CODES.invalidSequence, "lastSequence is invalid.");
      emitError(socket, ERROR_CODES.invalidSequence, "lastSequence is invalid.", session.meetingId);
      return;
    }

    if (session.stopping || session.finished) {
      ackFailure(ack, ERROR_CODES.invalidState, "This recording is already stopping.");
      emitError(socket, ERROR_CODES.invalidState, "This recording is already stopping.", session.meetingId);
      return;
    }

    if (payload.lastSequence !== session.lastReceivedSequence) {
      const message = `Missing audio chunks: lastSequence ${payload.lastSequence}, received ${session.lastReceivedSequence}.`;
      ackFailure(ack, ERROR_CODES.invalidSequence, message);
      await failSession(session, ERROR_CODES.invalidSequence, "Audio chunks were missing before stop.");
      return;
    }

    session.stopping = true;
    ackAccepted(ack);

    socket.emit("meeting:status", {
      meetingId: session.meetingId,
      status: "processing",
    });

    try {
      await prisma.meeting.updateMany({
        where: {
          id: session.meetingId,
          workspaceId: session.workspaceId,
          status: "recording",
        },
        data: { status: "processing" },
      });
    } catch (error) {
      console.error("[stt] could not mark meeting processing", error);
    }

    await finalizeAndComplete(session, true);
  };

  io.on("connection", (socket) => {
    console.log(`[socket] connected ${socket.id}`);

    socket.on("meeting:start", (payload, ack) => {
      void startMeeting(socket, payload, ack).catch((error: unknown) => {
        console.error("[socket] meeting:start failed", error);
        ackFailure(ack, ERROR_CODES.internalError, "Internal server error.");
      });
    });

    socket.on("audio:chunk", (payload) => {
      try {
        handleAudioChunk(socket, payload);
      } catch (error) {
        console.error("[socket] audio:chunk failed", error);
        emitError(socket, ERROR_CODES.internalError, "Internal server error.");
      }
    });

    socket.on("meeting:stop", (payload, ack) => {
      void stopMeeting(socket, payload, ack).catch((error: unknown) => {
        console.error("[socket] meeting:stop failed", error);
        ackFailure(ack, ERROR_CODES.internalError, "Internal server error.");
      });
    });

    socket.on("disconnect", (reason) => {
      console.log(`[socket] disconnected ${socket.id} (${reason})`);
      const session = sessionsBySocket.get(socket.id);
      if (!session || session.finished || session.stopping) {
        return;
      }

      // No automatic resume: finalize what was received, persist it, and let
      // A3 finish notes if configured. The client must fetch via GET afterward.
      session.stopping = true;
      void (async () => {
        try {
          await prisma.meeting.updateMany({
            where: {
              id: session.meetingId,
              workspaceId: session.workspaceId,
              status: "recording",
            },
            data: { status: "processing" },
          });
        } catch (error) {
          console.error("[stt] could not mark disconnected meeting processing", error);
        }
        await finalizeAndComplete(session, false);
      })();
    });
  });

  return io;
};
