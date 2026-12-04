# MeetBrief — Vinxa Web PRD
Status: aligned with official statement; confirm mentor approval if required.

## Target user and problem
Team leads on back-to-back calls need clean, shareable notes without manually documenting meetings or installing software.

## Product journey
Open app → consent → select microphone or shared browser tab → record → watch live transcript → stop → automatic structured notes → copy read-only share link.

## Must ship (official)
- Record from microphone and from a shared browser tab (two independently working modes).
- Streaming transcript with under 2 seconds of lag.
- Speaker labels and timestamps on every line.
- Summary, decisions and action items automatically when recording stops.
- Shareable read-only notes link.
- Desktop Chrome and Edge compatibility; no installation.

## MVP implementation decisions
- Retain consent, visible recording indicator, private workspace authorization, and capture cleanup.
- Persist finalized transcript and notes in PostgreSQL so share links survive refresh/restart.
- Do not retain raw audio or display video. Stream audio transiently only; disclose processing by external providers.
- Use provider diarization, not identity recognition. Owners/deadlines only when supported by transcript; otherwise null/Unassigned.
- Minimal recent meetings list only if core path is working; combined mic+tab capture, keyword search, Markdown/PDF export and deletion UI are deferred, not official must-ship requirements. Retain a simple private delete endpoint for data cleanup after core completion if time permits.
- No login system beyond an isolated server-issued workspace session.

## Out of scope
All official stretch goals (live highlights, Q&A, multilingual, Jira/Azure DevOps webhooks), bots, analytics, calendars, object storage, RAG, custom speaker models and enterprise management.

## Acceptance
Real live two-person conversation, measured under-2-second transcription lag, speaker labels and timestamps, final words preserved, automatic structured notes, public read-only share opened independently by jury, both browsers tested. No fake results.

## Confirm before implementation
Organizer STT/LLM credentials, streaming diarization and interim support, audio encoding and channel requirements, quota, hosting with persistent WebSockets, database, provider retention settings, and event rules. Latency is a requirement to test, not a guaranteed SLA.
