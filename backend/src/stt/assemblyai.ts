import WebSocket, { type RawData } from "ws";

/**
 * AssemblyAI Streaming v3 live transcription transport.
 *
 * Endpoint: wss://streaming.assemblyai.com/v3/ws
 * speech_model=assemblyai-stt-3-7-realtime
 * sample_rate=16000
 * encoding=pcm_s16le
 * speaker_labels=true
 * language_codes=en
 * Authentication: Authorization header containing raw ASSEMBLYAI_API_KEY, without Bearer or Token prefixes.
 */
export const ASSEMBLYAI_LISTEN_URL = "wss://streaming.assemblyai.com/v3/ws";

const CONNECT_TIMEOUT_MS = 10_000;
const FINALIZE_TIMEOUT_MS = 15_000;
const KEEPALIVE_INTERVAL_MS = 15_000;

export type SttErrorCode = "STT_CONNECTION_FAILED" | "STT_FINALIZATION_FAILED";

export class SttError extends Error {
  readonly code: SttErrorCode;

  constructor(code: SttErrorCode, message: string) {
    super(message);
    this.name = "SttError";
    this.code = code;
  }
}

export interface AssemblyAIWord {
  text?: string;
  start?: number;
  end?: number;
  confidence?: number;
  speaker?: string;
  word_is_final?: boolean;
}

export interface AssemblyAITurnMessage {
  type: "Turn";
  turn_order?: number;
  turn_is_formatted?: boolean;
  end_of_turn?: boolean;
  transcript?: string;
  speaker_label?: string;
  speaker_confidence?: number;
  words?: AssemblyAIWord[];
}

export interface AssemblyAIBeginMessage {
  type: "Begin";
  id?: string;
  expires_at?: number;
  configuration?: unknown;
}

export interface AssemblyAITerminationMessage {
  type: "Termination";
  audio_duration_seconds?: number;
  session_duration_seconds?: number;
}

export interface AssemblyAIErrorMessage {
  type: "Error";
  error_code?: number;
  error?: string;
}

export type AssemblyAIMessage =
  | AssemblyAIBeginMessage
  | AssemblyAITurnMessage
  | AssemblyAITerminationMessage
  | AssemblyAIErrorMessage
  | { type: string; [key: string]: unknown };

export interface AssemblyAIStreamCallbacks {
  /** Called when the Begin event arrives from AssemblyAI. */
  onBegin?: (message: AssemblyAIBeginMessage) => void;
  /** Called for every Turn frame. */
  onTurn: (message: AssemblyAITurnMessage) => void;
  /** Called once for an unrecoverable provider or transport failure. */
  onFatal: (error: SttError) => void;
}

const rawDataToString = (data: RawData): string => {
  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  return Buffer.from(data).toString("utf8");
};

export const ASSEMBLYAI_STREAM_QUERY = {
  speech_model: "assemblyai-stt-3-7-realtime",
  sample_rate: "16000",
  encoding: "pcm_s16le",
  speaker_labels: "true",
  language_codes: "en",
} as const;

export const buildAssemblyAIStreamUrl = (): string => {
  const query = new URLSearchParams(ASSEMBLYAI_STREAM_QUERY);
  return `${ASSEMBLYAI_LISTEN_URL}?${query.toString()}`;
};

/**
 * Thin wrapper around one AssemblyAI streaming WebSocket. It owns the socket,
 * connection timeout, Terminate handshake and termination waiting.
 */
export class AssemblyAIStream {
  private readonly apiKey: string;
  private readonly callbacks: AssemblyAIStreamCallbacks;

  private socket: WebSocket | null = null;
  private keepAliveTimer: NodeJS.Timeout | null = null;
  private finalizeTimer: NodeJS.Timeout | null = null;
  private connectTimer: NodeJS.Timeout | null = null;

  private ready = false;
  private closing = false;
  private fatalReported = false;
  private finalizing = false;
  private finalized = false;

  private finalizeResolve: (() => void) | null = null;
  private finalizeReject: ((error: SttError) => void) | null = null;
  private finalizePromise: Promise<void> | null = null;

  constructor(apiKey: string, callbacks: AssemblyAIStreamCallbacks) {
    this.apiKey = apiKey;
    this.callbacks = callbacks;
  }

  get isReady(): boolean {
    return this.ready && this.socket?.readyState === WebSocket.OPEN;
  }

  get bufferedAmount(): number {
    return this.socket?.bufferedAmount ?? 0;
  }

  /**
   * Opens the provider socket and resolves only when the WebSocket is ready.
   * Authentication uses the raw ASSEMBLYAI_API_KEY without Bearer or Token prefixes.
   */
  connect(): Promise<void> {
    if (this.socket) {
      return Promise.reject(new SttError("STT_CONNECTION_FAILED", "Speech provider is already connecting."));
    }

    const socket = new WebSocket(buildAssemblyAIStreamUrl(), {
      headers: { Authorization: this.apiKey },
      handshakeTimeout: CONNECT_TIMEOUT_MS,
    });
    this.socket = socket;

    return new Promise<void>((resolve, reject) => {
      let settled = false;

      const settle = (callback: () => void): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        callback();
      };

      this.connectTimer = setTimeout(() => {
        settle(() => {
          reject(new SttError("STT_CONNECTION_FAILED", "Speech provider connection timed out."));
          this.terminate();
        });
      }, CONNECT_TIMEOUT_MS);

      socket.once("open", () => {
        // AssemblyAI establishes the WebSocket, but real readiness is confirmed
        // when the server emits the "Begin" event. We can also settle open immediately
        // or wait for Begin. To align with meeting:ready upon receiving Begin,
        // we resolve connect when the socket opens, and socket.ts emits meeting:ready on Begin.
        this.ready = true;
        this.startKeepAlive();
        settle(resolve);
      });

      socket.once("unexpected-response", (_request, response) => {
        console.error("[stt] AssemblyAI WebSocket handshake rejected", {
          statusCode: response.statusCode ?? "unknown",
        });
        settle(() => {
          reject(
            new SttError(
              "STT_CONNECTION_FAILED",
              `Speech provider rejected the connection (HTTP ${response.statusCode ?? "unknown"}).`,
            ),
          );
          this.terminate();
        });
      });

      socket.on("message", (data) => {
        this.handleMessage(data);
      });

      socket.on("error", (error: Error) => {
        if (!this.ready) {
          settle(() => {
            reject(new SttError("STT_CONNECTION_FAILED", "Speech provider connection failed."));
            this.terminate();
          });
          return;
        }
        this.reportFatal(
          new SttError("STT_CONNECTION_FAILED", `Speech provider connection error: ${error.message}`),
        );
      });

      socket.on("close", (code, reason) => {
        this.ready = false;
        this.stopKeepAlive();
        if (!this.finalizing && !this.closing && !this.fatalReported) {
          this.reportFatal(
            new SttError(
              "STT_CONNECTION_FAILED",
              `Speech provider closed the connection unexpectedly (${code}${reason.length > 0 ? `: ${reason.toString()}` : ""}).`,
            ),
          );
        }
        this.resolveFinalize();
      });
    });
  }

  /**
   * Sends a binary PCM audio frame.
   */
  sendAudio(chunk: Buffer): void {
    if (!this.isReady || !this.socket) {
      throw new SttError("STT_CONNECTION_FAILED", "Speech provider is not accepting audio.");
    }

    this.socket.send(chunk, { binary: true }, (error?: Error) => {
      if (error) {
        this.reportFatal(
          new SttError("STT_CONNECTION_FAILED", `Speech provider send failed: ${error.message}`),
        );
      }
    });
  }

  /**
   * Sends Terminate, waits for remaining results and Termination message / close.
   */
  finalize(timeoutMs = FINALIZE_TIMEOUT_MS): Promise<void> {
    if (this.finalizePromise) {
      return this.finalizePromise;
    }
    if (this.finalized) {
      return Promise.resolve();
    }

    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      this.finalizing = true;
      this.finalized = true;
      return Promise.reject(
        new SttError("STT_FINALIZATION_FAILED", "Speech provider connection is not open."),
      );
    }

    this.finalizing = true;
    this.ready = false;
    this.stopKeepAlive();

    this.finalizePromise = new Promise<void>((resolve, reject) => {
      this.finalizeResolve = resolve;
      this.finalizeReject = reject;
    });

    this.finalizeTimer = setTimeout(() => {
      this.rejectFinalize(
        new SttError("STT_FINALIZATION_FAILED", "Speech provider finalization timed out."),
      );
      this.terminate();
    }, timeoutMs);

    try {
      socket.send(JSON.stringify({ type: "Terminate" }));
    } catch {
      this.rejectFinalize(
        new SttError("STT_FINALIZATION_FAILED", "Could not send termination to the speech provider."),
      );
      this.terminate();
    }

    return this.finalizePromise;
  }

  /** Releases every provider resource. Safe to call more than once. */
  close(): void {
    this.closing = true;
    this.ready = false;
    this.stopKeepAlive();
    if (this.finalizeTimer) {
      clearTimeout(this.finalizeTimer);
      this.finalizeTimer = null;
    }
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }

    const socket = this.socket;
    if (!socket) {
      return;
    }

    if (socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify({ type: "Terminate" }));
      } catch {
        // Ignore
      }
      socket.close();
    } else if (socket.readyState === WebSocket.CONNECTING) {
      socket.terminate();
    } else {
      socket.terminate();
    }

    const timer = setTimeout(() => {
      try {
        socket.terminate();
      } catch {
        // Already closed.
      }
    }, 1_000);
    timer.unref();
  }

  private startKeepAlive(): void {
    this.stopKeepAlive();
    this.keepAliveTimer = setInterval(() => {
      if (this.socket?.readyState !== WebSocket.OPEN || this.finalizing || this.closing) {
        return;
      }
      try {
        this.socket.send(JSON.stringify({ type: "KeepAlive" }));
      } catch {
        // Ignore keepalive send failures
      }
    }, KEEPALIVE_INTERVAL_MS);
    this.keepAliveTimer.unref();
  }

  private stopKeepAlive(): void {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  private handleMessage(data: RawData): void {
    let message: AssemblyAIMessage;
    try {
      message = JSON.parse(rawDataToString(data)) as AssemblyAIMessage;
    } catch {
      console.warn("[stt] ignored malformed provider message");
      return;
    }

    if (message.type === "Begin") {
      if (this.callbacks.onBegin) {
        this.callbacks.onBegin(message as AssemblyAIBeginMessage);
      }
      return;
    }

    if (message.type === "Turn") {
      this.callbacks.onTurn(message as AssemblyAITurnMessage);
      return;
    }

    if (message.type === "Termination") {
      this.resolveFinalize();
      return;
    }

    if (message.type === "Error") {
      const err = message as AssemblyAIErrorMessage;
      console.error(`[stt] provider error frame: code=${err.error_code ?? "unknown"} message=${err.error ?? "unknown"}`);
      if (!this.ready && !this.finalizing) {
        this.reportFatal(
          new SttError("STT_CONNECTION_FAILED", `Speech provider error: ${err.error ?? "unknown"}`),
        );
      }
    }
  }

  private resolveFinalize(): void {
    if (!this.finalizeResolve || this.finalized) {
      return;
    }
    this.finalized = true;
    this.finalizing = true;
    if (this.finalizeTimer) {
      clearTimeout(this.finalizeTimer);
      this.finalizeTimer = null;
    }
    const resolve = this.finalizeResolve;
    this.finalizeResolve = null;
    this.finalizeReject = null;
    resolve();
  }

  private rejectFinalize(error: SttError): void {
    if (!this.finalizeReject || this.finalized) {
      return;
    }
    this.finalized = true;
    if (this.finalizeTimer) {
      clearTimeout(this.finalizeTimer);
      this.finalizeTimer = null;
    }
    const reject = this.finalizeReject;
    this.finalizeResolve = null;
    this.finalizeReject = null;
    reject(error);
  }

  private reportFatal(error: SttError): void {
    if (this.fatalReported || this.closing) {
      return;
    }
    this.fatalReported = true;

    if (this.finalizing) {
      this.rejectFinalize(
        new SttError("STT_FINALIZATION_FAILED", "Speech provider failed while finalizing."),
      );
      return;
    }

    this.callbacks.onFatal(error);
  }

  private terminate(): void {
    this.closing = true;
    this.ready = false;
    this.stopKeepAlive();
    try {
      this.socket?.terminate();
    } catch {
      // Already terminated.
    }
  }
}
