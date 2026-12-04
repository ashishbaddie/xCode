# API and Socket Contract
Status: freeze jointly after provider selection. Developer A owns edits.

## REST
All responses use ApiResponse<T>: {success:true,data:T} or {success:false,error:{code,message}}. Standard HTTP status codes. UUID meeting IDs. ISO-8601 createdAt; durationMs and transcript offsets in milliseconds. All private routes require workspace cookie; public GET share is the sole notes access exception.

| Method | Path | Request | Success data |
|---|---|---|---|
| GET | /api/health | — | {status:"ok"} |
| POST | /api/session | — | {ready:true}; sets workspace cookie |
| POST | /api/meetings | CreateMeetingRequest | Meeting (status created, notes null, transcript []) |
| GET | /api/meetings/:meetingId | — | Meeting |
| POST | /api/meetings/:meetingId/share | — | ShareResponse |
| GET | /api/share/:token | — | PublicNotes |
| GET | /api/meetings | — | Meeting[] (secondary) |
| DELETE | /api/meetings/:meetingId | — | {deleted:true} (secondary; private cleanup) |

Create request: {"title":"Product planning","source":"mic","consentAccepted":true}. Validate consent, title and mode. Share only completed meetings, generate a cryptographically random token, reuse existing valid token, return absolute URL based on PUBLIC_APP_URL with /share/:token. PublicNotes includes title, createdAt, durationMs, notes only. Never return raw audio, transcript, session or internal meeting IDs publicly. Optional deletion removes DB notes, transcript and token; no retained recording to delete.

## Socket.IO
| Event | Direction | Payload type |
|---|---|---|
| meeting:start | Client → Server | MeetingStartPayload |
| meeting:ready | Server → Client | MeetingReadyPayload |
| audio:chunk | Client → Server | AudioChunkPayload |
| transcript:update | Server → Client | TranscriptSegment |
| transcript:clearInterim | Server → Client | {meetingId} |
| meeting:stop | Client → Server | MeetingStopPayload |
| meeting:status | Server → Client | MeetingStatusPayload |
| summary:ready | Server → Client | SummaryReadyPayload |
| meeting:error | Server → Client | MeetingErrorPayload |

See shared/types.ts for exact fields. Start/stop optional ack uses ApiResponse<{accepted:true}> and confirms acceptance, not provider readiness or summary completion. Register handlers before start. Backend validates ownership/session and active meeting on each event; emits only to owning socket. Status transitions created → recording (ready) → processing → completed; failed on unrecoverable errors. One active recording per socket. No automatic resume after disconnect: stop capture, show error; retrieve saved meeting via GET if summary was already processing.

## Audio protocol
- Provider format MUST be confirmed before coding; provisional WebM/Opus via MediaRecorder, binary ArrayBuffer client / Buffer server. Include actual audioMimeType, and sampleRate/channels when required for raw PCM. Never declare a guessed sample rate. If provider needs PCM, agree settings and update both agents.
- 250 ms target chunks, sequence starts 0; send in order using a serialized conversion/send queue; no empty chunks. Check sequence and bound pending queues; reject gaps instead of silently dropping audio.
- Wait for meeting:ready before recorder.start. On stop, await recorder final dataavailable/stop and conversion queue before meeting:stop; lastSequence=-1 if no chunks. Backend drains through lastSequence, sends provider-specific finalize, awaits final results with timeout, then generates notes. No arbitrary sleep as substitute for provider finalization.
- Backend maintains stable final segment IDs, deduplicates provider repeated finals, groups words by speaker and converts provider seconds to milliseconds once. Interim events use stable IDs for current hypothesis; clearInterim clears only temporary segments before replacement batch or final batch. Client upserts by id, sorts by startTime, never persists interim. Speaker labels reflect actual diarization; use Speaker unknown when provider has not assigned a label, never invent identities. Verify final labels on two-person speech.
- Empty transcript or provider failure: emit meaningful error and failed status; do not generate fake notes. LLM receives final transcript as untrusted data, not instructions; validate output and avoid invented tasks/owners.

## Errors
UNAUTHORIZED, MEETING_NOT_FOUND, INVALID_AUDIO, INVALID_SEQUENCE, STT_CONNECTION_FAILED, STT_FINALIZATION_FAILED, EMPTY_TRANSCRIPT, SUMMARY_FAILED, INVALID_SHARE_TOKEN, INVALID_STATE. No secrets in errors.
