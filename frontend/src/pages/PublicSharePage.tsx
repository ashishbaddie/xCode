import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Clock3,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { PublicNotes } from "@meetbrief/shared";
import { AppLogo } from "../components/AppLogo";
import { NotesContent } from "../components/NotesContent";
import { PreviewBadge } from "../components/PreviewBadge";
import { getErrorMessage } from "../lib/api";
import { formatDuration, formatMeetingDateTime } from "../lib/format";
import { meetingService } from "../services/meetingService";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export const PublicSharePage = () => {
  const { token } = useParams<{ token: string }>();
  const [publicNotes, setPublicNotes] = useState<PublicNotes | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useDocumentTitle(publicNotes ? `${publicNotes.title} · Shared notes` : "Shared notes");

  useEffect(() => {
    let cancelled = false;

    if (!token) {
      setError("This share link is incomplete.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    meetingService
      .getPublicNotes(token)
      .then((notes) => {
        if (!cancelled) {
          setPublicNotes(notes);
          setIsLoading(false);
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(requestError));
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const header = (
    <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link to="/" aria-label="MeetBrief home">
          <AppLogo />
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
          <LockKeyhole className="h-3 w-3 text-emerald-500" />
          Read-only notes
        </span>
      </div>
    </header>
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas">
        {header}
        <main className="mx-auto max-w-5xl animate-pulse px-4 py-12 sm:px-6 lg:py-16">
          <div className="h-3 w-28 rounded bg-slate-200" />
          <div className="mt-4 h-10 w-2/3 rounded bg-slate-200" />
          <div className="mt-3 h-4 w-1/3 rounded bg-slate-200" />
          <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-4">
              <div className="h-48 rounded-2xl border border-slate-200 bg-white" />
              <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
            </div>
            <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
          </div>
        </main>
      </div>
    );
  }

  if (!publicNotes) {
    return (
      <div className="min-h-screen bg-canvas">
        {header}
        <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center sm:px-6">
          <span className="grid h-16 w-16 place-items-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
            <AlertCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-6 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
            This link is unavailable
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {error ?? "The share link may have expired or been removed."}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
          >
            Go to MeetBrief
            <ArrowRight className="h-4 w-4" />
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      {header}

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-8 shadow-card sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand-100/70 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                <Sparkles className="h-3.5 w-3.5" />
                Shared meeting notes
              </span>
              <PreviewBadge />
            </div>
            <h1 className="mt-4 max-w-3xl text-balance text-3xl font-semibold leading-[1.15] tracking-[-0.04em] text-ink-950 sm:text-4xl">
              {publicNotes.title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                {formatMeetingDateTime(publicNotes.createdAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                {formatDuration(publicNotes.durationMs)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <NotesContent notes={publicNotes.notes} />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">
                Meeting details
              </h2>
              <dl className="mt-3 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-slate-500">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Date
                  </dt>
                  <dd className="text-right font-medium text-ink-900">
                    {formatMeetingDateTime(publicNotes.createdAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-slate-500">
                    <Clock3 className="h-3.5 w-3.5" />
                    Duration
                  </dt>
                  <dd className="font-medium text-ink-900">
                    {formatDuration(publicNotes.durationMs)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Private by default
              </div>
              <p className="mt-3 text-xs leading-5 text-emerald-900/70">
                This page only exposes the shared notes and meeting metadata. The private transcript
                and any raw audio are never included.
              </p>
            </div>

            <div className="rounded-2xl bg-ink-950 p-5 text-white shadow-float">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">
                <Sparkles className="h-3.5 w-3.5 text-brand-300" />
                MeetBrief
              </div>
              <p className="mt-3 text-sm font-medium leading-6 text-white/85">
                Clear meeting notes, decisions and next steps — automatically.
              </p>
              <Link
                to="/"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-300 transition-colors hover:text-brand-200"
              >
                Open MeetBrief
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>
        </div>

        <footer className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-6 text-[11px] text-slate-400 sm:flex-row">
          <span>Shared read-only via MeetBrief.</span>
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="h-3 w-3" />
            No editing or transcript access
          </span>
        </footer>
      </main>
    </div>
  );
};
