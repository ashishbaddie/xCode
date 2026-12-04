import WebSocket, { type RawData } from "ws";

/**
 * Deepgram live transcription transport.
 *
 * The browser sends a WebM/Opus container produced by MediaRecorder, so no
 * `encoding` or `sample_rate` query parameters are sent. Deepgram detects the
 * container/codec from the stream itself.
 */
export const DEEPGRAM_LISTEN_URL = "wss://api.deepgram.com/v1/listen";

const CONNECT_TIMEOUT_MS = 10_000;
const FINALIZE_TIMEOUT_MS = 15_000;
const KEEPALIVE_INTERVAL_MS = 4_000;

export type SttErrorCode = "STT_CONNECTION_FAILED" | "STT_FINALIZATION_FAILED";

export class SttError extends Error {
  readonly code: SttErrorCode;

  constructor(code: SttErrorCode, message: string) {
    super(message);
    this.name = "SttError";
    this.code = code;
  }
}

export interface DeepgramWord {
  word?: string;
  punctuated_word?: string;
  start?: number;
  end?: number;
  confidence?: number;
  speaker?: number;
}

export interface DeepgramAlternative {
  transcript?: string;
  confidence?: number;
  words?: DeepgramWord[];
}

export interface DeepgramResultsMessage {
  type: "Results";
  channel_index?: number[];
  start?: number;
  duration?: number;
  is_final?: boolean;
  speech_final?: boolean;
  from_finalize?: boolean;
  channel?: {
    alternatives?: DeepgramAlternative[];
  };
}

interface DeepgramControlMessage {
  type?: string;
  variant?: string;
  description?: string;
}

export interface DeepgramStreamCallbacks {
  /** Called for every Results frame, in the order received. */
  onResults: (message: DeepgramResultsMessage) => void;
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

export const DEEPGRAM_STREAM_QUERY = {
  model: "nova-3",
  language: "en-US",
  interim_results: "true",
  diarize_model: "latest",
  smart_format: "true",
  endpointing: "300",
} as const;

export const buildDeepgramStreamUrl = (): string => {
  const query = new URLSearchParams(DEEPGRAM_STREAM_QUERY);
  return `${DEEPGRAM_LISTEN_URL}?${query.toString()}`;
};

/**
 * Thin wrapper around one Deepgram listen WebSocket. It owns the socket,
 * keepalive timer, connection timeout and finalization handshake; transcript
 * interpretation and persistence live above it.
 */
export class DeepgramStream {
  private readonly apiKey: string;
  private readonly callbacks: DeepgramStreamCallbacks;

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

  constructor(apiKey: string, callbacks: DeepgramStreamCallbacks) {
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
   * Opens the provider socket and resolves only when the WebSocket is ready to
   * accept audio. Credentials are sent in the Authorization header, never in
   * the URL or logs.
   */
  connect(): Promise<void> {
    if (this.socket) {
      return Promise.reject(new SttError("STT_CONNECTION_FAILED", "Speech provider is already connecting."));
    }

    const socket = new WebSocket(buildDeepgramStreamUrl(), {
      headers: { Authorization: `Token ${this.apiKey}` },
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
        this.ready = true;
        this.startKeepAlive();
        settle(resolve);
      });

      socket.once("unexpected-response", (_request, response) => {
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
        // A close during finalization means Deepgram has delivered every
        // remaining result; there will be no further messages.
        this.resolveFinalize();
      });
    });
  }

  /**
   * Sends a binary audio frame. WebSocket `send` preserves call order, and the
   * caller serializes chunks, so audio reaches Deepgram in the exact sequence
   * received from the browser.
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
   * Flushes buffered audio and closes the provider stream. `Metadata` (or the
   * socket close that follows it) confirms that every final result has been
   * delivered, so the caller can safely wait for transcript persistence.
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
      socket.send(JSON.stringify({ type: "Finalize" }));
      socket.send(JSON.stringify({ type: "CloseStream" }));
    } catch {
      this.rejectFinalize(
        new SttError("STT_FINALIZATION_FAILED", "Could not finalize the speech provider stream."),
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
        socket.send(JSON.stringify({ type: "CloseStream" }));
      } catch {
        // The socket is already unusable; terminate below.
      }
      socket.close();
    } else if (socket.readyState === WebSocket.CONNECTING) {
      socket.terminate();
    } else {
      socket.terminate();
    }

    // Guarantee the socket cannot linger if the peer never finishes the close
    // handshake. This only affects the network socket, never transcript data.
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
        // KeepAlive must be a text frame, not binary.
        this.socket.send(JSON.stringify({ type: "KeepAlive" }));
      } catch {
        this.reportFatal(
          new SttError("STT_CONNECTION_FAILED", "Could not send a speech provider keepalive."),
        );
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
    let message: DeepgramControlMessage | DeepgramResultsMessage;
    try {
      message = JSON.parse(rawDataToString(data)) as DeepgramControlMessage | DeepgramResultsMessage;
    } catch {
      console.warn("[stt] ignored malformed provider message");
      return;
    }

    if (message.type === "Results") {
      this.callbacks.onResults(message as DeepgramResultsMessage);
      return;
    }

    if (message.type === "Metadata") {
      this.resolveFinalize();
      return;
    }

    if (message.type === "Error") {
      // SchemaError frames are non-fatal per Deepgram, but still useful to log.
      const control = message as DeepgramControlMessage;
      console.error(
        `[stt] provider error frame (${control.variant ?? "unknown"}): ${control.description ?? "no description"}`,
      );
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
