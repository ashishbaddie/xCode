import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import type { ApiResponse } from "@meetbrief/shared";

type HealthData = { status: "ok" };
type CheckState = "checking" | "ok" | "error";

const STATE_LABELS: Record<CheckState, string> = {
  checking: "Checking",
  ok: "Connected",
  error: "Unavailable",
};

const STATE_STYLES: Record<CheckState, string> = {
  checking: "bg-amber-100 text-amber-800 ring-amber-200",
  ok: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  error: "bg-rose-100 text-rose-800 ring-rose-200",
};

function App() {
  const [apiState, setApiState] = useState<CheckState>("checking");
  const [socketState, setSocketState] = useState<CheckState>("checking");

  useEffect(() => {
    const controller = new AbortController();

    const checkHealth = async () => {
      try {
        const response = await fetch("/api/health", { signal: controller.signal });
        const body = (await response.json()) as ApiResponse<HealthData>;
        setApiState(body.success && body.data.status === "ok" ? "ok" : "error");
      } catch {
        if (!controller.signal.aborted) {
          setApiState("error");
        }
      }
    };

    void checkHealth();

    const socket = io();
    socket.on("connect", () => setSocketState("ok"));
    socket.on("connect_error", () => setSocketState("error"));

    return () => {
      controller.abort();
      socket.off();
      socket.disconnect();
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-12 text-slate-100">
      <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
          Vinxa Web
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">MeetBrief</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Monorepo foundation is running. Product features are intentionally not implemented
          yet.
        </p>

        <dl className="mt-8 grid gap-3 sm:grid-cols-2" aria-live="polite">
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
            <dt className="text-sm font-medium text-slate-300">REST API</dt>
            <dd
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATE_STYLES[apiState]}`}
            >
              {STATE_LABELS[apiState]}
            </dd>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
            <dt className="text-sm font-medium text-slate-300">Socket.IO</dt>
            <dd
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATE_STYLES[socketState]}`}
            >
              {STATE_LABELS[socketState]}
            </dd>
          </div>
        </dl>

        <p className="mt-6 text-xs text-slate-500">
          Frontend :5173 · Backend :3001 · Same-origin proxy for /api and /socket.io
        </p>
      </section>
    </main>
  );
}

export default App;
