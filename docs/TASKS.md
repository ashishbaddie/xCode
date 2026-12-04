# Five-Hour Task Plan
A = backend lead; B = frontend; both = integration and demo.

| Elapsed | A | B | Joint checkpoint |
|---|---|---|---|
| 00:00–00:15 | Confirm providers/format, initialize shared workspace | Confirm UX, clone after foundation commit | PRD approved if required, contract frozen |
| 00:15–00:45 | Express, Socket.IO, DB, session, health and creation | React, routes, proxy, API/socket clients | Both start, REST and socket connect; deploy skeleton if possible |
| 00:45–01:40 | Streaming STT, interim/final, diarization, finalization | Mic/tab capture, consent, recording UI, live transcript | Real speech appears |
| 01:40–02:00 | Debug provider/transport | Debug capture/rendering | Both audio modes, real speaker labels, timestamps, measure latency, final words preserved |
| 02:00–02:50 | LLM, notes persistence, share API | Notes/processing UI, public share page | Core implementation complete |
| 02:50–03:15 | Integration fixes | Integration fixes | Live recording → notes → independent share link |
| 03:15–03:55 | Deploy backend and built frontend same-origin, reliability | Polish and verify production UI | Public HTTPS/WSS app |
| 03:55–04:35 | Acceptance tests | Acceptance tests | Chrome/Edge, measured latency and share access |
| 04:35–05:00 | Technical pitch | Demo operation | Feature freeze; rehearse and fix only critical blockers |

## Working agreement
Commit small changes; integrate every 30–45 minutes using regular merge commits. Both sync from main after merge. A coordinates root lockfile updates. Tag known-good integrated main after first audio pass and complete MVP. If stuck 10 minutes, debug together. Deploy early; do not wait until last hour to discover hosting limitations.

## Priority
1. Real mic and tab audio, live streaming, speaker labels and timestamps, latency.
2. Finalization and automatic summary/decisions/action items.
3. Durable notes and public read-only sharing.
4. Chrome/Edge, consent, indicator, errors and cleanup; integrate privacy controls from the beginning.
5. Only after all official checks pass: optional delete endpoint/UI, minimal history, combined audio. Skip search, export and all stretch goals for this event. No permanent audio storage.

## Demo
Five minutes if allotted: 30s problem, 30s consent/start, 60s two-person conversation, 30s separate tab capture demonstration, 45s automatic notes, 60s independent public share, 45s architecture/close. Rehearse transitions. Use two real voices and explicit decisions, tasks, owners. Do not rely on prerecorded transcript or fabricated notes.
