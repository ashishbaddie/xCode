# Architecture — MeetBrief

## Stack
React + Vite + TypeScript, Tailwind CSS, Lucide React, Zustand, React Router; Node.js + Express + TypeScript; Socket.IO; PostgreSQL + Prisma; npm workspaces. Organizer-provided streaming STT and LLM first; Deepgram and Gemini only if available and permitted. No object storage or raw audio persistence.

## Layout and ownership
```
frontend/       # Developer B: capture, UI, API/socket client
backend/        # Developer A: server, STT, LLM, DB, sharing
shared/types.ts # Developer A; changes require agreement
shared/package.json # created during foundation
docs/          # shared planning documents
AGENTS.md
PROMPTS.md
.env.example
.gitignore
package.json    # Developer A manages root config/lockfile
```
Developer A creates root workspace configuration and a shared package named @meetbrief/shared exporting types.ts before splitting branches. Both import shared types via that package. Use type-only imports. Coordinate all npm installs affecting root lockfile; one developer regenerates and commits it at a time. Both own integration and demo.

## Data flow
1. User accepts consent, selects mode and explicitly clicks capture. For tab call getDisplayMedia({video:true,audio:true}) directly from user gesture; check audio tracks and keep video track only for capture lifecycle, never send/store it. For mic use getUserMedia({audio:true}).
2. Establish workspace session, create meeting, open socket and send meeting:start. Register listeners before emitting. Wait for meeting:ready before starting recorder.
3. Capture audio only; use MediaRecorder WebM/Opus if provider accepts it, otherwise agree PCM/AudioWorklet configuration before implementing. Send ordered binary chunks (initial target 250 ms). No base64 or permanent audio storage.
4. Backend streams to STT, normalizes speaker labels/timestamps, replaces interim updates and persists final segments without duplicates. Audio is only held transiently for forwarding.
5. Stop recorder, await final dataavailable and all asynchronous conversions, send meeting:stop with lastSequence, stop all tracks/nodes. Backend drains through lastSequence, finalizes provider and saves final transcript before LLM call.
6. Validate structured notes, persist them, emit summary:ready. Public share endpoint returns only notes and public metadata.

## Deployment and sessions
Prefer one HTTPS origin: Express serves built frontend and SPA fallback after API routes; persistent Socket.IO on same server. Local Vite proxy forwards /api and /socket.io (WebSocket enabled) to localhost:3001. Browser uses relative paths and same-origin cookie; no cross-origin credentials needed by default. Server-issued high-entropy opaque workspace session cookie, HttpOnly, SameSite=Lax, Secure in production. Persist session lookup or session hash in DB; validate ownership on every private REST and socket action. Public share route bypasses workspace auth only for GET. No public mutation or transcript/audio disclosure. Use random 32-byte share token; avoid logging it. Set no-store on private/public note responses. Keep API keys server-side.

## Defaults
Frontend 5173; backend 3001; /api; /socket.io; UUID meeting IDs; milliseconds relative to meeting start; zero-based chunk sequence. Use provider-supported audio format, not assumed encoding. Production hosting must support persistent WSS and SPA routes. Deploy skeleton early. Do not claim provider-side deletion or zero retention without verification.
