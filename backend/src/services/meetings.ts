import { randomBytes } from "node:crypto";
import type {
  AudioSource,
  Meeting as MeetingDto,
  MeetingNotes,
  PublicNotes,
  ShareResponse,
  TranscriptSegment,
} from "@meetbrief/shared";
import type { Meeting, PrismaClient, TranscriptSegment as TranscriptRow } from "@prisma/client";
import { ApiError, ERROR_CODES } from "../http/errors.js";

export interface CreateMeetingInput {
  title: string;
  source: AudioSource;
}

type MeetingWithTranscript = Meeting & { transcript: TranscriptRow[] };

export const toTranscriptDto = (segment: TranscriptRow): TranscriptSegment => ({
  id: segment.id,
  meetingId: segment.meetingId,
  speaker: segment.speaker,
  text: segment.text,
  startTime: segment.startTime,
  endTime: segment.endTime,
  isFinal: segment.isFinal,
});

export const toMeetingDto = (meeting: MeetingWithTranscript): MeetingDto => ({
  id: meeting.id,
  title: meeting.title,
  status: meeting.status,
  source: meeting.source,
  createdAt: meeting.createdAt.toISOString(),
  durationMs: meeting.durationMs,
  notes: (meeting.notes as MeetingNotes | null) ?? null,
  transcript: meeting.transcript.map(toTranscriptDto),
});

const transcriptInclude = {
  transcript: { orderBy: [{ startTime: "asc" as const }, { id: "asc" as const }] },
};

export const createMeeting = async (
  prisma: PrismaClient,
  workspaceId: string,
  input: CreateMeetingInput,
): Promise<MeetingDto> => {
  const meeting = await prisma.meeting.create({
    data: {
      workspaceId,
      title: input.title,
      source: input.source,
      status: "created",
      consentAcceptedAt: new Date(),
    },
    include: transcriptInclude,
  });
  return toMeetingDto(meeting);
};

export const findMeetingForWorkspace = async (
  prisma: PrismaClient,
  workspaceId: string,
  meetingId: string,
): Promise<MeetingDto | null> => {
  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, workspaceId },
    include: transcriptInclude,
  });
  return meeting ? toMeetingDto(meeting) : null;
};

export const listMeetingsForWorkspace = async (
  prisma: PrismaClient,
  workspaceId: string,
): Promise<MeetingDto[]> => {
  const meetings = await prisma.meeting.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    include: transcriptInclude,
  });
  return meetings.map(toMeetingDto);
};

const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export const ensureShareTokenForMeeting = async (
  prisma: PrismaClient,
  workspaceId: string,
  meetingId: string,
  publicAppUrl: string,
): Promise<ShareResponse> => {
  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, workspaceId },
    select: { id: true, status: true, notes: true, shareToken: true },
  });

  if (!meeting) {
    throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
  }

  if (meeting.status !== "completed" || meeting.notes === null) {
    throw new ApiError(409, ERROR_CODES.invalidState, "Only completed meetings with notes can be shared.");
  }

  let token = meeting.shareToken;
  if (!token) {
    const generated = randomBytes(24).toString("base64url");
    const updated = await prisma.meeting.updateMany({
      where: { id: meetingId, workspaceId, shareToken: null },
      data: { shareToken: generated, shareCreatedAt: new Date() },
    });
    if (updated.count === 1) {
      token = generated;
    } else {
      const reloaded = await prisma.meeting.findFirst({
        where: { id: meetingId, workspaceId },
        select: { shareToken: true },
      });
      if (!reloaded?.shareToken) {
        throw new ApiError(500, ERROR_CODES.internalError, "Could not create share link.");
      }
      token = reloaded.shareToken;
    }
  }

  const baseUrl = publicAppUrl.replace(/\/+$/, "");
  return { shareUrl: `${baseUrl}/share/${encodeURIComponent(token)}` };
};

export const findPublicNotesByShareToken = async (
  prisma: PrismaClient,
  token: string,
): Promise<PublicNotes | null> => {
  if (!SHARE_TOKEN_PATTERN.test(token)) {
    return null;
  }

  const meeting = await prisma.meeting.findUnique({
    where: { shareToken: token },
    select: {
      title: true,
      createdAt: true,
      durationMs: true,
      status: true,
      notes: true,
    },
  });

  if (!meeting || meeting.status !== "completed" || meeting.notes === null) {
    return null;
  }

  return {
    title: meeting.title,
    createdAt: meeting.createdAt.toISOString(),
    durationMs: meeting.durationMs,
    notes: meeting.notes as unknown as MeetingNotes,
  };
};

export const deleteMeetingForWorkspace = async (
  prisma: PrismaClient,
  workspaceId: string,
  meetingId: string,
): Promise<{ deleted: true }> => {
  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, workspaceId },
    select: { id: true, status: true },
  });

  if (!meeting) {
    throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
  }

  if (meeting.status === "recording" || meeting.status === "processing") {
    throw new ApiError(
      409,
      ERROR_CODES.invalidState,
      "Cannot delete a meeting while it is recording or processing.",
    );
  }

  await prisma.meeting.deleteMany({
    where: { id: meetingId, workspaceId },
  });

  return { deleted: true };
};
