export type AudioSource = "mic" | "tab";
export type MeetingStatus = "created" | "recording" | "processing" | "completed" | "failed";
export interface TranscriptSegment {
  id: string; meetingId: string; speaker: string; text: string;
  startTime: number; endTime: number; // milliseconds relative to recording start
  isFinal: boolean;
}
export interface ActionItem { task: string; owner: string | null; deadline: string | null; }
export interface MeetingNotes { title: string; summary: string; decisions: string[]; actionItems: ActionItem[]; }
export interface Meeting {
  id: string; title: string; status: MeetingStatus; source: AudioSource;
  createdAt: string; durationMs: number; notes: MeetingNotes | null;
  transcript: TranscriptSegment[];
}
export interface CreateMeetingRequest { title: string; source: AudioSource; consentAccepted: true; }
export interface PublicNotes { title: string; createdAt: string; durationMs: number; notes: MeetingNotes; }
export interface ShareResponse { shareUrl: string; }
export interface ApiError { code: string; message: string; }
export type ApiResponse<T> = { success: true; data: T } | { success: false; error: ApiError };
export type Ack = (result: ApiResponse<{ accepted: true }>) => void;
export interface MeetingStartPayload { meetingId: string; audioMimeType: string; sampleRate?: number; channels?: number; }
export interface MeetingReadyPayload { meetingId: string; }
// Browser sends ArrayBuffer; Node receives Buffer (a Uint8Array subtype).
export interface AudioChunkPayload { meetingId: string; sequence: number; chunk: ArrayBuffer | Uint8Array; }
export interface MeetingStopPayload { meetingId: string; lastSequence: number; }
export interface MeetingStatusPayload { meetingId: string; status: MeetingStatus; }
export interface SummaryReadyPayload { meetingId: string; notes: MeetingNotes; }
export interface MeetingErrorPayload { meetingId?: string; code: string; message: string; }
export interface ClientToServerEvents {
  "meeting:start": (payload: MeetingStartPayload, ack?: Ack) => void;
  "audio:chunk": (payload: AudioChunkPayload) => void;
  "meeting:stop": (payload: MeetingStopPayload, ack?: Ack) => void;
}
export interface ServerToClientEvents {
  "meeting:ready": (payload: MeetingReadyPayload) => void;
  "transcript:update": (payload: TranscriptSegment) => void;
  "transcript:clearInterim": (payload: { meetingId: string }) => void;
  "meeting:status": (payload: MeetingStatusPayload) => void;
  "summary:ready": (payload: SummaryReadyPayload) => void;
  "meeting:error": (payload: MeetingErrorPayload) => void;
}
