import assert from "node:assert/strict";
import test from "node:test";
import type { TranscriptSegment } from "@meetbrief/shared";
import { useRecordingStore } from "../src/stores/recordingStore.ts";

const segment = (
  id: string,
  text: string,
  startTime: number,
  endTime: number,
  isFinal: boolean,
): TranscriptSegment => ({
  id,
  meetingId: "meeting-1",
  speaker: "Speaker 1",
  text,
  startTime,
  endTime,
  isFinal,
});

test("prepare enters starting and begin enters recording", () => {
  useRecordingStore.getState().reset();
  useRecordingStore.getState().prepare("meeting-1", "mic");

  assert.equal(useRecordingStore.getState().phase, "starting");
  assert.equal(useRecordingStore.getState().meetingId, "meeting-1");

  useRecordingStore.getState().begin("meeting-1", "mic");

  assert.equal(useRecordingStore.getState().phase, "recording");
  assert.equal(useRecordingStore.getState().elapsedMs, 0);
});

test("interim is replaced and cleared when its final segment arrives", () => {
  const store = useRecordingStore.getState();
  store.reset();
  store.begin("meeting-1", "mic");

  const interim = segment("segment-1", "hello", 0, 400, false);
  store.setInterim(interim);
  assert.equal(useRecordingStore.getState().interim?.text, "hello");

  store.setInterim(segment("segment-1", "hello there", 0, 700, false));
  assert.equal(useRecordingStore.getState().interim?.text, "hello there");

  const final = segment("segment-1", "hello there", 0, 700, true);
  store.upsertSegment(final);

  assert.equal(useRecordingStore.getState().interim, null);
  assert.equal(useRecordingStore.getState().segments.length, 1);
  assert.equal(useRecordingStore.getState().segments[0]?.text, "hello there");
});

test("clearInterim only clears the active meeting hypothesis", () => {
  const store = useRecordingStore.getState();
  store.reset();
  store.begin("meeting-1", "mic");
  store.setInterim(segment("segment-1", "temporary", 0, 300, false));

  store.clearInterim("meeting-2");
  assert.equal(useRecordingStore.getState().interim?.text, "temporary");

  store.clearInterim("meeting-1");
  assert.equal(useRecordingStore.getState().interim, null);
});

test("final segments upsert by id and remain sorted by start time", () => {
  const store = useRecordingStore.getState();
  store.reset();
  store.begin("meeting-1", "tab");

  store.upsertSegment(segment("later", "second", 2_000, 2_500, true));
  store.upsertSegment(segment("earlier", "first", 1_000, 1_500, true));
  store.upsertSegment(segment("later", "second updated", 2_000, 2_600, true));

  const segments = useRecordingStore.getState().segments;
  assert.deepEqual(
    segments.map((item) => item.id),
    ["earlier", "later"],
  );
  assert.equal(segments[1]?.text, "second updated");
  assert.equal(segments.length, 2);
});
