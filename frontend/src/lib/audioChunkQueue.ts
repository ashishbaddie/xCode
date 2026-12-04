import type { AudioChunkPayload } from "@meetbrief/shared";

export const DEFAULT_MAX_PENDING_CHUNKS = 24;

export interface AudioChunkSource {
  readonly size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

export type AudioChunkEmitter = (payload: AudioChunkPayload) => void;

/**
 * Serializes Blob -> ArrayBuffer conversion and socket emission.
 *
 * Browsers do not guarantee that independent arrayBuffer() promises resolve in
 * recorder order, so every chunk is chained through one queue. Sequence numbers
 * are assigned immediately before emission, starting at 0. A queue failure is
 * sticky: no later chunk is sent, so the caller can stop capture and report an
 * honest error instead of leaving a silent gap in the audio stream.
 */
export class AudioChunkQueue {
  private tail: Promise<void> = Promise.resolve();
  private pendingCount = 0;
  private nextSequence = 0;
  private latestSequence = -1;
  private failure: Error | null = null;

  constructor(
    private readonly meetingId: string,
    private readonly emit: AudioChunkEmitter,
    private readonly maxPending = DEFAULT_MAX_PENDING_CHUNKS,
  ) {}

  enqueue(source: AudioChunkSource): void {
    if (source.size === 0) {
      return;
    }

    if (this.failure) {
      throw this.failure;
    }

    if (this.pendingCount >= this.maxPending) {
      this.failure = new Error(
        "Audio upload fell behind the live connection. Recording stopped instead of dropping audio.",
      );
      throw this.failure;
    }

    this.pendingCount += 1;
    this.tail = this.tail.then(async () => {
      try {
        if (this.failure) {
          return;
        }

        const buffer = await source.arrayBuffer();
        if (buffer.byteLength === 0 || this.failure) {
          return;
        }

        const sequence = this.nextSequence;
        this.emit({ meetingId: this.meetingId, sequence, chunk: buffer });
        this.nextSequence = sequence + 1;
        this.latestSequence = sequence;
      } catch (error) {
        if (!this.failure) {
          this.failure =
            error instanceof Error
              ? error
              : new Error("Audio chunk conversion failed. Recording stopped.");
        }
      } finally {
        this.pendingCount -= 1;
      }
    });
  }

  async flush(): Promise<void> {
    await this.tail;
    if (this.failure) {
      throw this.failure;
    }
  }

  get lastSequence(): number {
    return this.latestSequence;
  }

  get pending(): number {
    return this.pendingCount;
  }
}
