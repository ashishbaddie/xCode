import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  AudioLines,
  ChevronRight,
  Clock3,
  FileText,
  ListChecks,
  Mic,
  MonitorUp,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PreviewBadge } from "../components/PreviewBadge";
import { StatusBadge } from "../components/StatusBadge";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { formatDuration, formatRelativeDay } from "../lib/format";
import { meetingDestination, sourceLabel } from "../lib/meeting";
import { useMeetingStore } from "../stores/meetingStore";

const todayLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
}).format(new Date());

const STAT_CARD = "rounded-2xl border border-slate-200 bg-white p-5 shadow-card";

const SourceIcon = ({ source }: { source: "mic" | "tab" }) => {
  const Icon = source === "mic" ? Mic : MonitorUp;
  return <Icon className="h-[18px] w-[18px]" />;
};

export const WorkspacePage = () => {
  useDocumentTitle("Overview");

  const meetings = useMeetingStore((state) => state.meetings);
  const isLoading = useMeetingStore((state) => state.isLoading);
  const error = useMeetingStore((state) => state.error);
  const loadMeetings = useMeetingStore((state) => state.loadMeetings);
  const deleteMeeting = useMeetingStore((state) => state.deleteMeeting);
  const deletingMeetingId = useMeetingStore((state) => state.deletingMeetingId);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    void loadMeetings();
  }, [loadMeetings]);

  const completedMeetings = meetings.filter((meeting) => meeting.status === "completed");
  const totalRecordedMs = completedMeetings.reduce(
    (total, meeting) => total + meeting.durationMs,
    0,
  );
  const openActions = completedMeetings.reduce(
    (total, meeting) => total + (meeting.notes?.actionItems.length ?? 0),
    0,
  );
  const latestCompleted = completedMeetings.find((meeting) => meeting.notes);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Workspace
            </p>
            <PreviewBadge />
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em] text-ink-950 sm:text-4xl">
            Overview
          </h1>
          <p className="mt-2 text-sm text-slate-500">{todayLabel}</p>
        </div>
        <Link
          to="/meetings/new"
          className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl bg-ink-950 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-ink-900 sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New meeting
        </Link>
      </header>

      <section className="relative overflow-hidden rounded-3xl bg-ink-950 px-6 py-8 shadow-float sm:px-9 sm:py-10">
        <div className="absolute inset-0 bg-grid opacity-70" />
        <div className="absolute -right-32 -top-40 h-[420px] w-[420px] rounded-full bg-brand-600/25 blur-[110px]" />
        <div className="absolute -bottom-48 left-1/3 h-[360px] w-[360px] rounded-full bg-sky-500/10 blur-[100px]" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-medium text-white/70">
              <Sparkles className="h-3.5 w-3.5 text-brand-300" />
              Live transcripts, decisions and next steps
            </div>
            <h2 className="mt-5 max-w-xl text-balance text-3xl font-semibold leading-[1.12] tracking-[-0.04em] text-white sm:text-[42px]">
              Turn every conversation into clear next steps.
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-7 text-white/55">
              Capture the meeting, follow the conversation live, and leave with structured notes
              you can share in one click.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/meetings/new"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-ink-950 shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5"
              >
                <Mic className="h-4 w-4" />
                Start a meeting
              </Link>
              {latestCompleted && (
                <Link
                  to={`/meetings/${latestCompleted.id}/notes`}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.09] hover:text-white"
                >
                  View latest notes
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-white/35">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                Consent before capture
              </span>
              <span className="inline-flex items-center gap-1.5">
                <AudioLines className="h-3.5 w-3.5" />
                Audio streamed transiently
              </span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-sm lg:ml-auto">
            <div className="absolute -inset-6 rounded-[32px] bg-brand-500/10 blur-2xl" />
            <div className="relative rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[11px] font-medium text-white/60">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-rose-400" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                  </span>
                  Listening
                </span>
                <span className="font-mono text-[11px] tabular-nums text-white/40">00:42</span>
              </div>

              <div className="mt-5 flex h-24 items-center justify-center gap-1.5">
                {[18, 34, 52, 28, 64, 44, 72, 38, 56, 24, 46, 30, 58, 20].map((height, index) => (
                  <span
                    key={`${height}-${index}`}
                    className="w-1.5 origin-center animate-wave rounded-full bg-gradient-to-t from-brand-500/40 to-brand-300"
                    style={{
                      height: `${height}px`,
                      animationDelay: `${index * 85}ms`,
                      animationDuration: `${900 + (index % 4) * 120}ms`,
                    }}
                  />
                ))}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {["Summary", "Decisions", "Actions"].map((label) => (
                  <div
                    key={label}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-center text-[10px] font-medium text-white/45"
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>

            <div className="absolute -bottom-6 -left-4 hidden w-48 rotate-[-3deg] rounded-xl border border-slate-200 bg-white p-3 shadow-float sm:block">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-brand-600">
                <Sparkles className="h-3 w-3" />
                Auto notes
              </div>
              <p className="mt-1 text-[11px] font-semibold text-ink-900">Ready when you stop</p>
              <p className="mt-0.5 text-[10px] text-slate-400">Shareable in one click</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Workspace statistics">
        <div className={STAT_CARD}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Meetings captured</p>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
              <AudioLines className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
            {isLoading ? "—" : completedMeetings.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Completed recordings</p>
        </div>
        <div className={STAT_CARD}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Time transcribed</p>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
              <Clock3 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
            {isLoading ? "—" : formatDuration(totalRecordedMs)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Across all meetings</p>
        </div>
        <div className={STAT_CARD}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Action items</p>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
              <ListChecks className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
            {isLoading ? "—" : openActions}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Extracted from notes</p>
        </div>
      </section>

      {error && (
        <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadMeetings({ force: true })}
          >
            Retry
          </Button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <section id="recent" className="min-w-0">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.025em] text-ink-950">
                Recent meetings
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Live sessions and generated notes in one place.
              </p>
            </div>
            {meetings.length > 0 && (
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500">
                {meetings.length} total
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="flex animate-pulse items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="h-11 w-11 rounded-xl bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/5 rounded bg-slate-100" />
                    <div className="h-2.5 w-1/3 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : meetings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-slate-400 ring-1 ring-slate-200">
                <Mic className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-ink-900">No meetings yet</h3>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">
                Start a recording to see the live transcript and generated notes here.
              </p>
              <Link
                to="/meetings/new"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
              >
                <Plus className="h-4 w-4" />
                Start a meeting
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {meetings.map((meeting) => (
                <div
                  key={meeting.id}
                  className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-px hover:border-slate-300 hover:shadow-card"
                >
                  <Link to={meetingDestination(meeting)} className="flex min-w-0 flex-1 items-center gap-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition-colors group-hover:border-brand-200 group-hover:bg-brand-50 group-hover:text-brand-600">
                      <SourceIcon source={meeting.source} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-ink-900 transition-colors group-hover:text-brand-700">
                          {meeting.title}
                        </h3>
                        <StatusBadge status={meeting.status} className="hidden sm:inline-flex" />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                        <span>{sourceLabel(meeting.source)}</span>
                        <span className="h-0.5 w-0.5 rounded-full bg-slate-300" />
                        <span>{formatRelativeDay(meeting.createdAt)}</span>
                        {meeting.status === "completed" && meeting.durationMs > 0 && (
                          <>
                            <span className="h-0.5 w-0.5 rounded-full bg-slate-300" />
                            <span>{formatDuration(meeting.durationMs)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <StatusBadge status={meeting.status} className="sm:hidden" />
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${meeting.title}`}
                    title="Delete meeting"
                    disabled={meeting.status === "recording" || meeting.status === "processing"}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(meeting.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-slate-400" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">
                How it works
              </h2>
            </div>
            <ol className="mt-4 space-y-4">
              {[
                {
                  step: "01",
                  title: "Consent & choose a source",
                  body: "Record your microphone or a shared browser tab.",
                },
                {
                  step: "02",
                  title: "Follow the live transcript",
                  body: "Speakers and timestamps update as the meeting unfolds.",
                },
                {
                  step: "03",
                  title: "Share the structured notes",
                  body: "Summary, decisions and action items in one read-only link.",
                },
              ].map((item) => (
                <li key={item.step} className="flex gap-3">
                  <span className="mt-0.5 font-mono text-[10px] font-semibold text-brand-500">
                    {item.step}
                  </span>
                  <div>
                    <p className="text-[13px] font-medium text-ink-900">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">{item.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">
                Capture modes
              </h2>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                2 modes
              </span>
            </div>
            <div className="mt-3 space-y-2">
              <div className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <Mic className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div>
                  <p className="text-xs font-semibold text-ink-900">Microphone</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                    In-room and online conversations.
                  </p>
                </div>
              </div>
              <div className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <MonitorUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div>
                  <p className="text-xs font-semibold text-ink-900">Browser tab</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                    Calls played through a shared tab.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-ink-900 bg-ink-950 p-5 text-white shadow-float">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Privacy by default
            </div>
            <p className="mt-3 text-[13px] leading-6 text-white/65">
              Raw audio is streamed for transcription only. MeetBrief stores the final transcript
              and notes — never video or permanent audio.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
              {[
                { icon: FileText, label: "Notes" },
                { icon: Share2, label: "Share" },
                { icon: ListChecks, label: "Actions" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="text-center">
                    <Icon className="mx-auto h-3.5 w-3.5 text-white/35" />
                    <p className="mt-1 text-[10px] text-white/35">{item.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete meeting?"
        description="This cannot be undone."
        isLoading={deletingMeetingId === deleteTarget}
        error={deleteError}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          void deleteMeeting(deleteTarget)
            .then(() => setDeleteTarget(null))
            .catch((error: unknown) => setDeleteError(error instanceof Error ? error.message : "Could not delete meeting."));
        }}
      />
    </div>
  );
};
