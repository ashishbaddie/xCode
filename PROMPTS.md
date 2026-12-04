# Stage-wise AI Agent Prompts

Prefix each prompt: Read AGENTS.md and every required document. Work only within your ownership. Follow shared/types.ts and docs/API_CONTRACT.md exactly. Report blockers and do not independently modify contracts.

## Setup — A only, before branching
Reconcile the confirmed STT/LLM provider and hosting with the planning documents. Confirm streaming diarization, interim results and audio format. Initialize minimal npm workspace root, shared package @meetbrief/shared exporting types.ts, frontend/backend package foundations, gitignore and env templates. Set up Vite proxy /api and /socket.io to localhost:3001 with WS support; agree same-origin deployment. Do not implement product features yet. Commit foundation to main; both developers branch from it. Coordinate lockfile changes.

## A1 — Backend foundation (00:15–00:45)
Implement Express/TypeScript, Socket.IO, Prisma/PostgreSQL, private workspace session, health and meeting creation APIs. Validate ownership and consent. Follow shared contract. Modify backend/ only; coordinate root dependencies with B. Run health and socket smoke tests.

## B1 — Frontend foundation (00:15–00:45)
Implement React/Vite/TypeScript, Tailwind, Lucide, Zustand and routing. Build simple recording, notes and public share route shells; central typed API/socket clients using same-origin paths and Vite proxy. Use isolated contract-compatible mocks only if needed. Modify frontend/ only.

## A2 — Streaming (00:45–01:40)
Implement actual provider-backed STT using confirmed official SDK/docs. Handle meeting readiness, ordered binary chunks, diarization, timestamps in ms, interim replacement/clear events, deduplicated final persistence, provider finalization and errors. No audio retention. Verify two-person speech. Do not fake speaker labels or results.

## B2 — Capture (00:45–01:40)
Implement consent-gated mic and browser-tab modes, user-gesture capture, actual audio-track checks, recording indicator, timer and live transcript. Use confirmed audio format and wait for meeting:ready. Serialize binary chunk conversions/sends; flush final chunk before stop. Upsert segments, clear interim on contract event, show speaker/timestamp every line. Handle permissions, tab ending, socket disconnect and release resources. No combined mode yet.

## Integration 1 (01:40–02:00)
Together test both audio modes, actual diarization, timestamps, observed latency and last words. Fix concrete failures, merge and tag working main.

## A3 — Notes/share (02:00–02:50)
After provider finalization, send complete final transcript as untrusted data to approved LLM. Validate MeetingNotes structured output; no invented owners/deadlines. Persist notes, emit summary:ready, implement private meeting retrieval, completed-meeting token creation and public read-only PublicNotes response. No raw audio storage, search, export or secondary features.

## B3 — Notes/share (02:00–02:50)
Connect real notes generation, processing/error UI, summary, decisions, action items, transcript view, share button and public read-only notes route. Support direct navigation to share link without private session. Remove mocks from demo path. No secondary features.

## Integration 2 (02:50–03:15)
Together test live recording through automatic notes and share URL on another device; merge and tag integrated main.

## A4 — Reliability/deploy (03:15–03:55)
Fix concrete failures: final chunk loss, duplicate segments, provider disconnect, invalid LLM output, auth and share access. Deploy same-origin HTTPS/WSS app with frontend build and SPA fallback. Verify database and env. No unrelated changes.

## B4 — Reliability/polish (03:15–03:55)
Polish existing recording/notes/share screens, typography, spacing and feedback without changing working behavior. Verify Chrome and Edge, real mic/tab capture and production sharing. Coordinate deployment with A.

## Integration prompt (any stage)
Compare actual frontend/backend with API_CONTRACT.md and shared/types.ts. Find concrete mismatches in endpoints, event names, payloads, binary format, timestamps, sequence, sessions or proxy. Propose smallest fix, obtain approval for cross-boundary changes, implement only within ownership and rerun relevant test. Do not rewrite working features.

## Final (03:55–05:00)
Run TESTING.md, measure lag, freeze at 04:35, rehearse live two-person demo. Only fix critical blockers after freeze.
