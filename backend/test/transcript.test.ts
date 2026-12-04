import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { AssemblyAITurnMessage } from "../src/stt/assemblyai.js";
import {
  buildFinalSegments,
  buildInterimSegment,
  maxSegmentEndTime,
  segmentFingerprint,
  UNKNOWN_SPEAKER,
} from "../src/stt/transcript.js";

const meetingId = "11111111-1111-4111-8111-111111111111";

const finalTurnMessage = (overrides: Partial<AssemblyAITurnMessage> = {}): AssemblyAITurnMessage => ({
  type: "Turn",
  turn_order: 0,
  turn_is_formatted: true,
  end_of_turn: true,
  transcript: "Hello there. Hi, how are you?",
  speaker_label: "A",
  words: [
    { text: "Hello", start: 100, end: 400, speaker: "A", word_is_final: true },
    { text: "there.", start: 400, end: 700, speaker: "A", word_is_final: true },
    { text: "Hi,", start: 2100, end: 2300, speaker: "B", word_is_final: true },
    { text: "how", start: 2300, end: 2500, speaker: "B", word_is_final: true },
    { text: "are", start: 2500, end: 2600, speaker: "B", word_is_final: true },
    { text: "you?", start: 2600, end: 2900, speaker: "B", word_is_final: true },
  ],
  ...overrides,
});

describe("final transcript normalization", () => {
  test("groups consecutive words by real diarization speaker and converts to ms", () => {
    const segments = buildFinalSegments(meetingId, finalTurnMessage());

    assert.equal(segments.length, 2);
    assert.deepEqual(
      segments.map((segment) => ({
        speaker: segment.speaker,
        text: segment.text,
        startTime: segment.startTime,
        endTime: segment.endTime,
        isFinal: segment.isFinal,
      })),
      [
        { speaker: "Speaker A", text: "Hello there.", startTime: 100, endTime: 700, isFinal: true },
        { speaker: "Speaker B", text: "Hi, how are you?", startTime: 2100, endTime: 2900, isFinal: true },
      ],
    );
    for (const segment of segments) {
      assert.equal(segment.meetingId, meetingId);
      assert.match(segment.id, /^seg_[0-9a-f]{32}$/);
    }
  });

  test("produces stable IDs for repeated provider finals", () => {
    const first = buildFinalSegments(meetingId, finalTurnMessage());
    const repeated = buildFinalSegments(meetingId, finalTurnMessage());
    assert.deepEqual(
      first.map((segment) => segment.id),
      repeated.map((segment) => segment.id),
    );
    assert.deepEqual(
      first.map(segmentFingerprint),
      repeated.map(segmentFingerprint),
    );
  });

  test("uses Speaker unknown when diarization has not assigned a label", () => {
    const message = finalTurnMessage({
      speaker_label: "PENDING",
      words: [
        { text: "No", start: 0, end: 200, speaker: "PENDING", word_is_final: true },
        { text: "label", start: 200, end: 400, speaker: "PENDING", word_is_final: true },
        { text: "here", start: 400, end: 600, speaker: "PENDING", word_is_final: true },
      ],
    });

    const segments = buildFinalSegments(meetingId, message);
    assert.equal(segments.length, 1);
    assert.equal(segments[0].speaker, UNKNOWN_SPEAKER);
    assert.equal(segments[0].text, "No label here");
  });

  test("falls back to the formatted transcript when no words are returned", () => {
    const message = finalTurnMessage({
      words: [],
      transcript: "  A short   fallback.  ",
    });

    const segments = buildFinalSegments(meetingId, message);
    assert.equal(segments.length, 1);
    assert.equal(segments[0].text, "A short fallback.");
    assert.equal(segments[0].startTime, 0);
    assert.equal(segments[0].endTime, 1000);
    assert.equal(segments[0].speaker, "Speaker A");
  });
});

describe("interim transcript normalization", () => {
  test("keeps the provided stable id for an evolving hypothesis", () => {
    const message = finalTurnMessage({ end_of_turn: false });
    const interim = buildInterimSegment(meetingId, message, "int_stable");

    assert.ok(interim);
    assert.equal(interim.id, "int_stable");
    assert.equal(interim.isFinal, false);
    assert.equal(interim.speaker, "Speaker A");
    assert.equal(interim.text, "Hello there. Hi, how are you?");
    assert.equal(interim.startTime, 100);
    assert.equal(interim.endTime, 2900);
  });

  test("returns null for empty hypotheses", () => {
    const message = finalTurnMessage({
      end_of_turn: false,
      transcript: "   ",
      words: [],
    });
    assert.equal(buildInterimSegment(meetingId, message, "int_empty"), null);
  });
});

describe("duration", () => {
  test("uses the latest final end time", () => {
    const segments = buildFinalSegments(meetingId, finalTurnMessage());
    assert.equal(maxSegmentEndTime(segments), 2900);
  });
});
