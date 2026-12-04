import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { DeepgramResultsMessage } from "../src/stt/deepgram.js";
import {
  buildFinalSegments,
  buildInterimSegment,
  maxSegmentEndTime,
  segmentFingerprint,
  UNKNOWN_SPEAKER,
} from "../src/stt/transcript.js";

const meetingId = "11111111-1111-4111-8111-111111111111";

const finalMessage = (overrides: Partial<DeepgramResultsMessage> = {}): DeepgramResultsMessage => ({
  type: "Results",
  start: 0,
  duration: 3.2,
  is_final: true,
  channel: {
    alternatives: [
      {
        transcript: "Hello there. Hi, how are you?",
        words: [
          { word: "hello", punctuated_word: "Hello", start: 0.1, end: 0.4, speaker: 0 },
          { word: "there", punctuated_word: "there.", start: 0.4, end: 0.7, speaker: 0 },
          { word: "hi", punctuated_word: "Hi,", start: 2.1, end: 2.3, speaker: 1 },
          { word: "how", punctuated_word: "how", start: 2.3, end: 2.5, speaker: 1 },
          { word: "are", punctuated_word: "are", start: 2.5, end: 2.6, speaker: 1 },
          { word: "you", punctuated_word: "you?", start: 2.6, end: 2.9, speaker: 1 },
        ],
      },
    ],
  },
  ...overrides,
});

describe("final transcript normalization", () => {
  test("groups consecutive words by real diarization speaker and converts to ms", () => {
    const segments = buildFinalSegments(meetingId, finalMessage());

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
        { speaker: "Speaker 1", text: "Hello there.", startTime: 100, endTime: 700, isFinal: true },
        { speaker: "Speaker 2", text: "Hi, how are you?", startTime: 2100, endTime: 2900, isFinal: true },
      ],
    );
    for (const segment of segments) {
      assert.equal(segment.meetingId, meetingId);
      assert.match(segment.id, /^seg_[0-9a-f]{32}$/);
    }
  });

  test("produces stable IDs for repeated provider finals", () => {
    const first = buildFinalSegments(meetingId, finalMessage());
    const repeated = buildFinalSegments(meetingId, finalMessage());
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
    const message = finalMessage({
      channel: {
        alternatives: [
          {
            transcript: "No label here",
            words: [
              { word: "no", punctuated_word: "No", start: 0, end: 0.2 },
              { word: "label", punctuated_word: "label", start: 0.2, end: 0.4 },
              { word: "here", punctuated_word: "here", start: 0.4, end: 0.6 },
            ],
          },
        ],
      },
    });

    const segments = buildFinalSegments(meetingId, message);
    assert.equal(segments.length, 1);
    assert.equal(segments[0].speaker, UNKNOWN_SPEAKER);
    assert.equal(segments[0].text, "No label here");
  });

  test("falls back to the formatted transcript when no words are returned", () => {
    const message = finalMessage({
      start: 1.5,
      duration: 2,
      channel: { alternatives: [{ transcript: "  A short   fallback.  " }] },
    });

    const segments = buildFinalSegments(meetingId, message);
    assert.equal(segments.length, 1);
    assert.equal(segments[0].text, "A short fallback.");
    assert.equal(segments[0].startTime, 1500);
    assert.equal(segments[0].endTime, 3500);
    assert.equal(segments[0].speaker, UNKNOWN_SPEAKER);
  });
});

describe("interim transcript normalization", () => {
  test("keeps the provided stable id for an evolving hypothesis", () => {
    const message = finalMessage({ is_final: false });
    const interim = buildInterimSegment(meetingId, message, "int_stable");

    assert.ok(interim);
    assert.equal(interim.id, "int_stable");
    assert.equal(interim.isFinal, false);
    assert.equal(interim.speaker, "Speaker 1");
    assert.equal(interim.text, "Hello there. Hi, how are you?");
    assert.equal(interim.startTime, 100);
    assert.equal(interim.endTime, 2900);
  });

  test("returns null for empty hypotheses", () => {
    const message = finalMessage({
      is_final: false,
      channel: { alternatives: [{ transcript: "   ", words: [] }] },
    });
    assert.equal(buildInterimSegment(meetingId, message, "int_empty"), null);
  });
});

describe("duration", () => {
  test("uses the latest final end time", () => {
    const segments = buildFinalSegments(meetingId, finalMessage());
    assert.equal(maxSegmentEndTime(segments), 2900);
  });
});
