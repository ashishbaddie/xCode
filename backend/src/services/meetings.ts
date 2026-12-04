import type { AudioSource, Meeting as MeetingDto, MeetingNotes, TranscriptSegment } from "@meetbrief/shared";
import type { Meeting, PrismaClient, TranscriptSegment as TranscriptRow } from "@prisma/client";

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
