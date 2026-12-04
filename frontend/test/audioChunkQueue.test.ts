import assert from "node:assert/strict";
import test from "node:test";
import type { AudioChunkPayload } from "@meetbrief/shared";
import {
  AudioChunkQueue,
  type AudioChunkSource,
} from "../src/lib/audioChunkQueue.ts";

const source = (
  value: number,
  delayMs = 0,
): AudioChunkSource => ({
  size: 1,
  arrayBuffer: () =>
    new Promise<ArrayBuffer>((resolve) => {
      setTimeout(() => resolve(new Uint8Array([value]).buffer), delayMs);
    }),
});

test("assigns zero-based sequence numbers in conversion order", async () => {
  const sent: AudioChunkPayload[] = [];
  const queue = new AudioChunkQueue("meeting-1", (payload) => sent.push(payload));

  queue.enqueue(source(0, 30));
  queue.enqueue(source(1, 10));
  queue.enqueue(source(2, 0));

  await queue.flush();

  assert.deepEqual(
    sent.map((payload) => payload.sequence),
    [0, 1, 2],
  );
  assert.deepEqual(
    sent.map((payload) => new Uint8Array(payload.chunk)[0]),
    [0, 1, 2],
  );
  assert.equal(queue.lastSequence, 2);
  assert.equal(queue.pending, 0);
});

test("ignores empty chunks and reports -1 when nothing was sent", async () => {
  const sent: AudioChunkPayload[] = [];
  const queue = new AudioChunkQueue("meeting-2", (payload) => sent.push(payload));

  queue.enqueue({
    size: 0,
    arrayBuffer: async () => new ArrayBuffer(0),
  });

  await queue.flush();

  assert.equal(sent.length, 0);
  assert.equal(queue.lastSequence, -1);
});

test("fails loudly when the pending queue is exhausted", async () => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const queue = new AudioChunkQueue("meeting-3", () => undefined, 1);
  queue.enqueue({
    size: 1,
    arrayBuffer: async () => {
      await gate;
      return new Uint8Array([1]).buffer;
    },
  });

  assert.throws(() => queue.enqueue(source(2)), /fell behind/);
  release?.();
  await assert.rejects(queue.flush(), /fell behind/);
});

test("stops sending and does not advance the sequence when emission fails", async () => {
  const queue = new AudioChunkQueue("meeting-4", () => {
    throw new Error("socket unavailable");
  });

  queue.enqueue(source(1));

  await assert.rejects(queue.flush(), /socket unavailable/);
  assert.equal(queue.lastSequence, -1);
});
