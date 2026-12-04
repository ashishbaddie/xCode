# Collaborative AI Agent Rules
Five-hour, two-developer Vinxa Web MVP. Official must-ship scope in docs/PRD.md takes precedence over all earlier plans.

## Read before coding
Read docs/PRD.md, docs/ARCHITECTURE.md, docs/API_CONTRACT.md, docs/TASKS.md, docs/TESTING.md and shared/types.ts. Use PROMPTS.md for the assigned stage only.

## Ownership and rules
- Developer A owns backend/, shared/, root config and lockfile; Developer B owns frontend/. Coordinate any cross-boundary edits and package installs.
- Import shared types from @meetbrief/shared. Do not duplicate interfaces or independently change endpoints, socket events, fields, units, format or environment names. Propose exact contract changes and obtain both developers' agreement first.
- Build official must-ship features first. No stretch goals, permanent audio storage, search or export during core development.
- No fake transcription, speakers, notes, persistence or sharing. Isolate development mocks and remove them from the demo path.
- Keep credentials server-side. Require consent before capture; show recording indicator; clean up tracks, timers, nodes and sockets. Never upload video or retain raw audio.
- Validate workspace ownership for private routes and socket events; public token is read-only notes access only.
- Wait for provider readiness, serialize audio chunks, finalize STT before LLM generation. Do not fabricate missing owners or deadlines.
- Preserve working features; no unrelated refactors. Run focused tests/type checks. No force-push, unreviewed conflict resolution or secret commits.
- Report real blockers. If stuck for ten minutes, debug together with logs.

## Completion report
Implemented functionality; changed files; tests and results; env requirements; integration steps; remaining blockers. Do not move to next stage until developer approves.
