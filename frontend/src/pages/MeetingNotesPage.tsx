import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  LockKeyhole,
  Mic,
  MonitorUp,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { NotesContent } from "../components/NotesContent";
import { PreviewBadge } from "../components/PreviewBadge";
import { ShareDialog } from "../components/ShareDialog";
import { StatusBadge } from "../components/StatusBadge";
import { TranscriptPanel } from "../components/TranscriptPanel";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { getErrorMessage } from "../lib/api";
import { formatDuration, formatMeetingDateTime } from "../lib/format";
import { sourceLabel } from "../lib/meeting";
import { useMeetingStore } from "../stores/meetingStore";

const DetailRow = ({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) => (
  <div className="flex items-start justify-between gap-3 py-2.5">
    <dt className="flex items-center gap-2 text-xs text-slate-500">
      <span className="text-slate-400">{icon}</span>
      {label}
    </dt>
    <dd className="text-right text-xs font-medium text-ink-900">{value}</dd>
  </div>
);

export const MeetingNotesPage = () => {
  const { meetingId } = useParams<{ meetingId: string }>();
  const activeMeeting = useMeetingStore((state) => state.activeMeeting);
  const loadMeeting = useMeetingStore((state) => state.loadMeeting);
  const shareMeeting = useMeetingStore((state) => state.shareMeeting);
  const deleteMeeting = useMeetingStore((state) => state.deleteMeeting);
  const deletingMeetingId = useMeetingStore((state) => state.deletingMeetingId);
  const isSharing = useMeetingStore((state) => state.isSharing);

  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const navigate = useNavigate();

  const meeting = activeMeeting?.id === meetingId ? activeMeeting : null;

  useDocumentTitle(meeting?.title ?? "Meeting notes");

  const requestMeeting = useCallback(async () => {
    if (!meetingId) {
      setLoadState("error");
      setLoadError("Meeting not found.");
      return;
    }

    setLoadState("loading");
    setLoadError(null);
    const loaded = await loadMeeting(meetingId);

    if (loaded) {
      setLoadState("ready");
    } else {
      setLoadState("error");
      setLoadError(useMeetingStore.getState().error ?? "Meeting not found.");
    }
  }, [meetingId, loadMeeting]);

  useEffect(() => {
    void requestMeeting();
  }, [requestMeeting]);

  const handleRefresh = async (): Promise<void> => {
    setIsRefreshing(true);
    await requestMeeting();
    setIsRefreshing(false);
  };

  const handleShare = async (): Promise<void> => {
    if (!meeting) {
      return;
    }

    setShareError(null);

    if (shareUrl) {
      setShareOpen(true);
      return;
    }

    try {
      const response = await shareMeeting(meeting.id);
      setShareUrl(response.shareUrl);
      setShareOpen(true);
    } catch (error) {
      setShareError(getErrorMessage(error));
    }
  };

  if (!meeting && loadState === "loading") {
    return (
      <div className="mx-auto max-w-6xl animate-pulse space-y-6">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="h-9 w-2/3 rounded bg-slate-200" />
        <div className="h-5 w-1/3 rounded bg-slate-200" />
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-4">
            <div className="h-44 rounded-2xl border border-slate-200 bg-white" />
            <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
          </div>
          <div className="h-96 rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
          Notes unavailable
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {loadError ?? "We could not load this meeting."}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => void requestMeeting()}>
            Retry
          </Button>
          <Link
            to="/"
            className="inline-flex h-10 items-center rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
          >
            Back to overview
          </Link>
        </div>
      </div>
    );
  }

  if (meeting.status === "created" || meeting.status === "recording") {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600">
          <Mic className="h-6 w-6" />
        </span>
        <div className="mt-4 flex justify-center">
          <StatusBadge status={meeting.status} />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
          {meeting.status === "recording" ? "This meeting is in progress" : "This meeting has not started"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Notes are generated after the recording stops and the final transcript is processed.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link
            to={`/meetings/${meeting.id}/live`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
          >
            <Mic className="h-4 w-4" />
            Open recording workspace
          </Link>
          <Link
            to="/"
            className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            Overview
          </Link>
        </div>
      </div>
    );
  }

  if (meeting.status === "failed") {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
          This meeting could not be processed
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          No notes were generated. The transcript may be incomplete, so MeetBrief did not invent a
          summary.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex h-10 items-center rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
        >
          Back to overview
        </Link>
      </div>
    );
  }

  if (meeting.status === "processing") {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="relative mx-auto h-16 w-16">
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-200" />
          <span className="relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-700/25">
            <Sparkles className="h-6 w-6" />
          </span>
        </div>
        <div className="mt-5 flex justify-center">
          <StatusBadge status="processing" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
          Notes are being generated
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          The final transcript is saved. MeetBrief is extracting the summary, decisions and action
          items.
        </p>
        <Button
          variant="secondary"
          className="mt-6"
          onClick={() => void handleRefresh()}
          isLoading={isRefreshing}
          leftIcon={!isRefreshing ? <RefreshCw className="h-4 w-4" /> : undefined}
        >
          Refresh status
        </Button>
      </div>
    );
  }

  if (!meeting.notes) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-400 shadow-card">
          <FileText className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
          Notes are not available
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          This meeting has finished, but no structured notes were saved. Refresh to check again.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => void handleRefresh()} isLoading={isRefreshing}>
            Refresh
          </Button>
          <Link
            to="/"
            className="inline-flex h-10 items-center rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
          >
            Back to overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-ink-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to overview
          </Link>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusBadge status={meeting.status} />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700">
              <Sparkles className="h-3 w-3" />
              Generated by MeetBrief
            </span>
            <PreviewBadge />
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-[-0.035em] text-ink-950 sm:text-3xl">
            {meeting.title}
          </h1>
          <p className="mt-1.5 text-xs text-slate-500">
            {formatMeetingDateTime(meeting.createdAt)} · {formatDuration(meeting.durationMs)} ·{" "}
            {sourceLabel(meeting.source)}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button
            variant="brand"
            size="lg"
            onClick={() => void handleShare()}
            isLoading={isSharing}
            leftIcon={!isSharing ? <Share2 className="h-4 w-4" /> : undefined}
            className="w-full sm:w-auto"
          >
            Share notes
          </Button>
          <Button
            variant="ghost"
            size="lg"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            leftIcon={<Trash2 className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Delete
          </Button>
        </div>
      </header>

      {shareError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {shareError}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <NotesContent notes={meeting.notes} />
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">
                  Meeting transcript
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {meeting.transcript.length} finalized segments
                </p>
              </div>
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-slate-200">
                <Mic className="h-4 w-4" />
              </span>
            </div>
            <div className="px-5 py-4">
              <TranscriptPanel
                segments={meeting.transcript}
                className="max-h-[440px] pr-1"
                emptyState={
                  <p className="py-10 text-center text-xs text-slate-400">
                    No transcript segments were saved.
                  </p>
                }
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">Meeting details</h2>
            <dl className="mt-2 divide-y divide-slate-100">
              <DetailRow
                icon={<CalendarDays className="h-3.5 w-3.5" />}
                label="Date"
                value={formatMeetingDateTime(meeting.createdAt)}
              />
              <DetailRow
                icon={<Clock3 className="h-3.5 w-3.5" />}
                label="Duration"
                value={formatDuration(meeting.durationMs)}
              />
              <DetailRow
                icon={
                  meeting.source === "mic" ? (
                    <Mic className="h-3.5 w-3.5" />
                  ) : (
                    <MonitorUp className="h-3.5 w-3.5" />
                  )
                }
                label="Source"
                value={sourceLabel(meeting.source)}
              />
            </dl>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-[11px] leading-5 text-slate-500 ring-1 ring-inset ring-slate-200">
              <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
              Private transcript. Public links expose notes only.
            </div>
          </div>

          <div className="flex items-center gap-2 px-1 text-[11px] text-slate-400">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            Final transcript saved with these notes.
          </div>
        </aside>
      </div>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        shareUrl={shareUrl ?? ""}
        meetingTitle={meeting.title}
      />
      <ConfirmDialog
        open={deleteOpen}
        title="Delete meeting?"
        description="This cannot be undone."
        isLoading={deletingMeetingId === meeting.id}
        error={deleteError}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          void deleteMeeting(meeting.id)
            .then(() => navigate("/"))
            .catch((error: unknown) => setDeleteError(error instanceof Error ? error.message : "Could not delete meeting."));
        }}
      />
    </div>
  );
};
