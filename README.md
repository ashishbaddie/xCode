# MeetBrief — Vinxa Web starter pack
Planning files and shared TypeScript contract aligned to official must-ship scope. The monorepo foundation is initialized; product features are not implemented yet.

## Foundation quick start

```bash
npm install
cp .env.example backend/.env   # fill real values when providers are confirmed
npm run dev                    # backend :3001 + frontend :5173
```

- Frontend: http://localhost:5173 (React + Vite + TypeScript + Tailwind)
- Backend: http://localhost:3001 (Express + TypeScript + Socket.IO)
- Shared contract: `@meetbrief/shared` (type-only imports from `shared/types.ts`)
- Vite proxies `/api` and `/socket.io` (WebSocket enabled) to `localhost:3001`
- Production target: one same-origin HTTPS/WSS deployment

Common scripts: `npm run dev`, `npm run build`, `npm run typecheck`, `npm run start`, `npm run preview`, `npm run clean`.

1. Confirm provider, audio protocol, hosting and event rules; update contract jointly.
2. Read AGENTS.md and docs/PRD.md.
3. Backend lead executes Setup in PROMPTS.md, commits foundation to main.
4. Create backend/frontend branches from same commit, then run A1/B1 in parallel.
5. Follow docs/TASKS.md and docs/TESTING.md. Use .env.example for placeholders only.

Original eight files have been revised. README, .env.example and .gitignore are added for setup. Search, export, combined capture and deletion UI are not official requirements; defer them. Raw audio is not retained. Actual APIs, hosting and latency still require verification.
