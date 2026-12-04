import type { Meeting, MeetingNotes, TranscriptSegment } from "@meetbrief/shared";

const segment = (
  id: string,
  meetingId: string,
  speaker: string,
  text: string,
  startTime: number,
  endTime: number,
): TranscriptSegment => ({
  id,
  meetingId,
  speaker,
  text,
  startTime,
  endTime,
  isFinal: true,
});

/**
 * Temporary B1 fixtures. These are contract-compatible Meeting/MeetingNotes
 * objects and never leave the development mock layer.
 */
export const mockMeetings: Meeting[] = [
  {
    id: "mtg-roadmap",
    title: "Q1 Product Roadmap Sync",
    status: "completed",
    source: "tab",
    createdAt: "2026-12-04T09:30:00.000Z",
    durationMs: 2_745_000,
    notes: {
      title: "Q1 Product Roadmap Sync",
      summary:
        "The team aligned on the Q1 roadmap, prioritizing the onboarding redesign before the analytics beta. Engineering needs the billing migration sequenced first, and design will validate the new activation flow with five customers before the plan is finalized.",
      decisions: [
        "Prioritize the onboarding redesign ahead of workspace customization.",
        "Move the analytics beta to the second half of Q1, after the billing migration.",
        "Run five customer validation sessions before finalizing the activation flow.",
      ],
      actionItems: [
        {
          task: "Share the onboarding prototype with five customers",
          owner: "Speaker 2",
          deadline: null,
        },
        {
          task: "Draft the billing migration sequencing plan",
          owner: "Speaker 1",
          deadline: "2026-12-11",
        },
        {
          task: "Prepare success metrics for the analytics beta",
          owner: "Speaker 2",
          deadline: null,
        },
        {
          task: "Bring the launch checklist draft to Monday review",
          owner: "Speaker 2",
          deadline: "2026-12-07",
        },
      ],
    },
    transcript: [
      segment(
        "seg-roadmap-1",
        "mtg-roadmap",
        "Speaker 1",
        "Let's start with the roadmap. The main question is whether onboarding or analytics leads Q1.",
        0,
        11_400,
      ),
      segment(
        "seg-roadmap-2",
        "mtg-roadmap",
        "Speaker 2",
        "Onboarding has the clearest activation impact. I'd prioritize the redesign and move analytics to the second half.",
        12_100,
        25_800,
      ),
      segment(
        "seg-roadmap-3",
        "mtg-roadmap",
        "Speaker 1",
        "That works if billing migration lands first. Engineering needs that sequencing before we commit dates.",
        26_400,
        38_900,
      ),
      segment(
        "seg-roadmap-4",
        "mtg-roadmap",
        "Speaker 2",
        "Agreed. I'll validate the new activation flow with five customers before we finalize it.",
        39_600,
        51_700,
      ),
      segment(
        "seg-roadmap-5",
        "mtg-roadmap",
        "Speaker 1",
        "So the decision is onboarding first, analytics beta after billing. Speaker 2 owns customer validation.",
        52_500,
        64_200,
      ),
      segment(
        "seg-roadmap-6",
        "mtg-roadmap",
        "Speaker 2",
        "And I'll prepare the success metrics for the analytics beta. No deadline yet — we need the migration plan first.",
        64_900,
        77_600,
      ),
      segment(
        "seg-roadmap-7",
        "mtg-roadmap",
        "Speaker 1",
        "Before we close, let's confirm the launch checklist owner next week.",
        2_682_000,
        2_691_500,
      ),
      segment(
        "seg-roadmap-8",
        "mtg-roadmap",
        "Speaker 2",
        "I'll bring a draft to the Monday review.",
        2_694_000,
        2_706_000,
      ),
    ],
  },
  {
    id: "mtg-onboarding",
    title: "Customer Onboarding Walkthrough",
    status: "completed",
    source: "mic",
    createdAt: "2026-12-03T15:00:00.000Z",
    durationMs: 1_980_000,
    notes: {
      title: "Customer Onboarding Walkthrough",
      summary:
        "Customer success reviewed the current onboarding journey and identified two friction points: too many setup choices before the first meeting, and an unclear handoff from the welcome email to the workspace. The team will keep the guided checklist and make integrations an optional post-activation step.",
      decisions: [
        "Keep the guided checklist for first-time workspaces.",
        "Move integrations setup to an optional post-activation step.",
        "Use a single welcome email with one clear next action.",
      ],
      actionItems: [
        {
          task: "Rewrite the welcome email sequence",
          owner: "Speaker 1",
          deadline: null,
        },
        {
          task: "Record a two-minute workspace tour",
          owner: "Speaker 2",
          deadline: "2026-12-09",
        },
      ],
    },
    transcript: [
      segment(
        "seg-onboarding-1",
        "mtg-onboarding",
        "Speaker 1",
        "Where do new customers get stuck today when they open the workspace for the first time?",
        0,
        8_900,
      ),
      segment(
        "seg-onboarding-2",
        "mtg-onboarding",
        "Speaker 2",
        "Mostly at the setup step. There are too many choices before they can start their first meeting.",
        9_500,
        20_400,
      ),
      segment(
        "seg-onboarding-3",
        "mtg-onboarding",
        "Speaker 1",
        "Let's keep the guided checklist, but move integrations to an optional step after activation.",
        21_000,
        32_600,
      ),
      segment(
        "seg-onboarding-4",
        "mtg-onboarding",
        "Speaker 2",
        "That should simplify the welcome email too. I can record a short workspace tour for the second email.",
        33_200,
        45_100,
      ),
    ],
  },
  {
    id: "mtg-critique",
    title: "Weekly Product Critique",
    status: "created",
    source: "tab",
    createdAt: "2026-12-02T13:15:00.000Z",
    durationMs: 0,
    notes: null,
    transcript: [],
  },
];

export const mockLiveScript: Array<{
  speaker: string;
  text: string;
}> = [
  {
    speaker: "Speaker 1",
    text: "Let's get started. The goal today is to lock the launch scope for next week.",
  },
  {
    speaker: "Speaker 2",
    text: "I'd keep the recording and notes flow in scope, and defer the combined capture mode.",
  },
  {
    speaker: "Speaker 1",
    text: "That feels right. We still need a clear consent step and a visible recording indicator.",
  },
  {
    speaker: "Speaker 2",
    text: "I'll review the consent copy and the recording states before Thursday.",
  },
  {
    speaker: "Speaker 1",
    text: "Decision: recording, live transcript and shareable notes ship first.",
  },
  {
    speaker: "Speaker 2",
    text: "I'll also prepare a short acceptance checklist for Chrome and Edge.",
  },
  {
    speaker: "Speaker 1",
    text: "Great. No deadline on the polish items until the core flow is verified.",
  },
];

export const mockGeneratedNotes: MeetingNotes = {
  title: "Launch scope review",
  summary:
    "The team agreed to protect the core recording, live transcript and shareable notes flow for launch. Combined capture and polish items stay out of the critical path until the two primary capture modes are verified in Chrome and Edge.",
  decisions: [
    "Ship recording, live transcript and shareable notes first.",
    "Defer the combined microphone and tab capture mode.",
    "Keep consent and the recording indicator in the launch scope.",
  ],
  actionItems: [
    {
      task: "Review consent copy and recording states",
      owner: "Speaker 2",
      deadline: null,
    },
    {
      task: "Prepare the Chrome and Edge acceptance checklist",
      owner: "Speaker 2",
      deadline: null,
    },
  ],
};
