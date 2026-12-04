import type { AudioSource, Meeting } from "@meetbrief/shared";

export const sourceLabel = (source: AudioSource): string =>
  source === "mic" ? "Microphone" : "Browser tab";

export const meetingDestination = (meeting: Meeting): string => {
  if (
    meeting.status === "completed" ||
    meeting.status === "processing" ||
    meeting.status === "failed"
  ) {
    return `/meetings/${meeting.id}/notes`;
  }

  return `/meetings/${meeting.id}/live`;
};
