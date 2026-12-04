import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  Mic,
  MonitorUp,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  X,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { MeetingStatus } from "@meetbrief/shared";
import { Button } from "../components/Button";
import { SpeakerAvatar } from "../components/SpeakerAvatar";
import { StatusBadge } from "../components/StatusBadge";
import { TranscriptPanel } from "../components/TranscriptPanel";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useLiveCapture } from "../hooks/useLiveCapture";
import { cn } from "../lib/cn";
import { formatMeetingDateTime, formatTimer } from "../lib/format";
import { sourceLabel } from "../lib/meeting";
import { getErrorMessage } from "../lib/api";
import { meetingService } from "../services/meetingService";
import { useMeetingStore } from "../stores/meetingStore";
import { useRecordingStore } from "../stores/recordingStore";

const ERROR_BARS = [10, 18, 26, 14, 22, 12, 20];

const SoundBars = ({ className }: { className?: string }) => (
  <span className={cn("flex h-5 items-center gap-[3px]", className)} aria-hidden="true">
    {ERROR_BARS.map((height, index) => (
      <span
        key={`${height}-${index}`}
        className="w-[2px] origin-center animate-wave rounded-full bg-current"
        style={{
          height: `${height}px`,
          animationDelay: `${index * 100}ms`,
          animationDuration: `${800 + (index % 3) * 160}ms`,
        }}
      />
    ))}
  </span>
);

const SOCKET_LABELS = {
  idle: "Not connected",
  connecting: "Connecting",
  connected: "Socket connected",
  disconnected: "Disconnected",
  error: "Connection error",
} as const;

export const LiveMeetingPage = () => {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();

  const activeMeeting = useMeetingStore((state) => state.activeMeeting);
  const loadMeeting = useMeetingStore((state) => state.loadMeeting);

  const phase = useRecordingStore((state) => state.phase);
  const elapsedMs = useRecordingStore((state) => state.elapsedMs);
  const segments = useRecordingStore((state) => state.segments);
  const interim = useRecordingStore((state) => state.interim);
  const resetRecording = useRecordingStore((state) => state.reset);
  const recordingError = useRecordingStore((state) => state.error);

  const { socketState, startCapture, stopCapture, resetConnection } = useLiveCapture();

  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catchUp, setCatchUp] = useState<Awaited<ReturnType<typeof meetingService.catchUp>> | null>(null);
  const [catchUpLoading, setCatchUpLoading] = useState(false);
  const [catchUpError, setCatchUpError] = useState<string | null>(null);

  const meeting = activeMeeting?.id === meetingId ? activeMeeting : null;

  useDocumentTitle(meeting?.title ?? "Meeting");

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

  useEffect(() => {
    resetConnection();
    resetRecording();
    return () => resetRecording();
  }, [meetingId, resetConnection, resetRecording]);

  useEffect(() => {
    if (meeting?.status === "completed" && meeting.notes) {
      navigate(`/meetings/${meeting.id}/notes`, { replace: true });
    }
  }, [meeting?.id, meeting?.notes, meeting?.status, navigate]);

  const handleStart = (): void => {
    if (!meeting) {
      return;
    }
    void startCapture(meeting);
  };

  const handleStop = async (): Promise<void> => {
    await stopCapture();
  };

  const handleCatchUp = async (): Promise<void> => {
    if (!meeting || !isRecording || catchUpLoading) return;
    setCatchUp(null);
    setCatchUpError(null);
    setCatchUpLoading(true);
    try {
      setCatchUp(await meetingService.catchUp(meeting.id));
    } catch (error) {
      setCatchUpError(getErrorMessage(error));
    } finally {
      setCatchUpLoading(false);
    }
  };

  const dismissCatchUp = (): void => {
    setCatchUp(null);
    setCatchUpError(null);
  };

  const handleReset = (): void => {
    resetConnection();
    resetRecording();
    void requestMeeting();
  };

  const isStarting = phase === "starting";
  const isRecording = phase === "recording";
  const isStopping = phase === "stopping";
  const isProcessing =
    phase === "processing" || phase === "stopping" || meeting?.status === "processing";
  const isFailed = phase === "error" || meeting?.status === "failed";
  const isNonResumable = !isFailed && !isRecording && meeting?.status === "recording";
  const isReady =
    meeting?.status === "created" &&
    !isStarting &&
    !isRecording &&
    !isProcessing &&
    !isFailed;

  const visualStatus: MeetingStatus = isRecording
    ? "recording"
    : isProcessing
      ? "processing"
      : isFailed
        ? "failed"
        : meeting?.status ?? "created";

  const speakers = Array.from(
    new Set([
      ...segments.map((segment) => segment.speaker),
      ...(interim ? [interim.speaker] : []),
    ]),
  );
  const activeSpeaker = interim?.speaker ?? segments[segments.length - 1]?.speaker ?? null;

  if (!meeting && loadState === "loading") {
    return (
      <div className="mx-auto max-w-5xl animate-pulse space-y-6">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="h-9 w-2/3 rounded bg-slate-200" />
        <div className="h-5 w-1/3 rounded bg-slate-200" />
        <div className="h-[520px] rounded-2xl border border-slate-200 bg-white" />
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
          Meeting unavailable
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
            <StatusBadge status={visualStatus} />
          </div>
          <h1 className="mt-3 truncate text-2xl font-semibold tracking-[-0.035em] text-ink-950 sm:text-3xl">
            {meeting.title}
          </h1>
          <p className="mt-1.5 text-xs text-slate-500">
            {formatMeetingDateTime(meeting.createdAt)} · {sourceLabel(meeting.source)}
          </p>
        </div>

        {isRecording && (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              variant="brand"
              size="lg"
              onClick={() => void handleCatchUp()}
              disabled={catchUpLoading}
              isLoading={catchUpLoading}
              leftIcon={!catchUpLoading ? <Sparkles className="h-4 w-4" /> : undefined}
              className="w-full sm:w-auto"
            >
              Catch me up
            </Button>
            <Button
              variant="danger"
              size="lg"
              onClick={() => void handleStop()}
              isLoading={isStopping}
              leftIcon={!isStopping ? <Square className="h-3.5 w-3.5 fill-current" /> : undefined}
              className="w-full sm:w-auto"
            >
              Stop & generate notes
            </Button>
          </div>
        )}
      </header>

      {(catchUpLoading || catchUp || catchUpError) && (
        <section className="animate-fade-in rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50/80 to-white p-4 shadow-card sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
                {catchUpLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              </span>
              <div>
                <h2 className="text-sm font-semibold text-ink-900">Catch me up</h2>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {catchUpLoading
                    ? "Reviewing the conversation so far…"
                    : catchUp
                      ? `Covered ${formatTimer(catchUp.fromMs)}–${formatTimer(catchUp.toMs)}`
                      : "Could not generate a catch-up yet."}
                </p>
              </div>
            </div>
            <button type="button" onClick={dismissCatchUp} className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="Dismiss catch-up">
              <X className="h-4 w-4" />
            </button>
          </div>
          {catchUpError ? (
            <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{catchUpError}</p>
          ) : catchUp && (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                ["What was discussed", catchUp.discussed],
                ["Decisions made", catchUp.decisions],
                ["What’s still open", catchUp.openItems],
              ].map(([title, text]) => (
                <div key={title} className="rounded-xl border border-slate-200/80 bg-white/80 p-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-brand-700">{title}</h3>
                  <p className="mt-2 text-xs leading-5 text-slate-600">{text || "Nothing captured yet."}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {recordingError && (
        <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {recordingError}
          </p>
          <Button variant="secondary" size="sm" onClick={handleReset}>
            Try again
          </Button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  isRecording ? "bg-rose-500 animate-pulse-soft" : "bg-slate-300",
                )}
              />
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">
                Live transcript
              </h2>
              {isRecording && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-600">
                  {formatTimer(elapsedMs)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <Radio className="h-3.5 w-3.5" />
              {segments.length} {segments.length === 1 ? "line" : "lines"}
            </div>
          </div>

          {isFailed ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
                <AlertCircle className="h-6 w-6" />
              </span>
              <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink-950">
                This session could not continue
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                {recordingError ??
                  "The recording session failed. No notes were generated."}
              </p>
              <Button
                variant="secondary"
                className="mt-5"
                onClick={handleReset}
                leftIcon={<RotateCcw className="h-4 w-4" />}
              >
                Try again
              </Button>
              <Link
                to="/meetings/new"
                className="mt-4 text-xs font-medium text-slate-500 transition-colors hover:text-ink-900"
              >
                Start a new meeting
              </Link>
            </div>
          ) : isProcessing ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <div className="relative">
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-200" />
                <span className="relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-700/25">
                  {isStopping ? (
                    <LoaderCircle className="h-6 w-6 animate-spin" />
                  ) : (
                    <Sparkles className="h-6 w-6" />
                  )}
                </span>
              </div>
              <h2 className="mt-6 text-xl font-semibold tracking-[-0.03em] text-ink-950">
                {isStopping ? "Finishing the recording" : "Turning the conversation into notes"}
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                {isStopping
                  ? "Sending the final audio and waiting for the transcript to be finalized."
                  : "Finalizing the transcript, then extracting the summary, decisions and action items."}
              </p>
              <div className="mt-7 w-full max-w-xs space-y-3 text-left">
                {isStopping ? (
                  <div className="flex items-center gap-2.5 text-xs font-medium text-ink-900">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-200">
                      <LoaderCircle className="h-3 w-3 animate-spin" />
                    </span>
                    Sending final audio and finalizing the transcript
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 text-xs text-slate-500">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
                        <Check className="h-3 w-3" />
                      </span>
                      Transcript finalized
                    </div>
                    <div className="flex items-center gap-2.5 text-xs font-medium text-ink-900">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-200">
                        <LoaderCircle className="h-3 w-3 animate-spin" />
                      </span>
                      Generating structured notes
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-slate-400">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-50 text-slate-400 ring-1 ring-slate-200">
                        <Clock3 className="h-3 w-3" />
                      </span>
                      Preparing the share link
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : isStarting ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl border border-brand-200 bg-brand-50 text-brand-600">
                <LoaderCircle className="h-6 w-6 animate-spin" />
              </span>
              <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink-950">
                Preparing secure capture
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                Waiting for the live transcription service to be ready. Your browser may ask for
                permission now.
              </p>
            </div>
          ) : isNonResumable ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
                <AlertCircle className="h-6 w-6" />
              </span>
              <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-ink-950">
                This meeting is already in progress
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                Recording cannot resume after this browser loses its audio capture. Start a new
                meeting to record again.
              </p>
              <Link
                to="/meetings/new"
                className="mt-5 inline-flex h-10 items-center rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
              >
                Start a new meeting
              </Link>
            </div>
          ) : isReady ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <div className="relative">
                <span className="absolute -inset-3 rounded-full bg-brand-100/70 blur-xl" />
                <span className="relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-700/25 ring-4 ring-white">
                  {meeting.source === "mic" ? (
                    <Mic className="h-6 w-6" />
                  ) : (
                    <MonitorUp className="h-6 w-6" />
                  )}
                </span>
              </div>
              <h2 className="mt-6 text-xl font-semibold tracking-[-0.03em] text-ink-950">
                Ready when you are
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                {meeting.source === "mic"
                  ? "Your browser will ask for microphone access when you start. Audio is streamed for transcription only."
                  : "Choose the browser tab, enable “Share tab audio,” and allow microphone access. Your voice and the tab audio are recorded; video is never uploaded."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Consent confirmed
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                  {meeting.source === "mic" ? (
                    <Mic className="h-3.5 w-3.5" />
                  ) : (
                    <MonitorUp className="h-3.5 w-3.5" />
                  )}
                  {sourceLabel(meeting.source)}
                </span>
              </div>
              <Button
                variant="brand"
                size="lg"
                className="mt-7 min-w-48"
                onClick={handleStart}
                leftIcon={
                  meeting.source === "mic" ? (
                    <Mic className="h-4 w-4" />
                  ) : (
                    <MonitorUp className="h-4 w-4" />
                  )
                }
              >
                Start recording
              </Button>
              <p className="mt-3 max-w-sm text-[11px] leading-5 text-slate-400">
                Recording starts only after the live transcription service confirms it is ready.
              </p>
            </div>
          ) : segments.length === 0 && !interim ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <div className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-rose-200" />
                <span className="relative grid h-12 w-12 place-items-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-500/25">
                  <Mic className="h-5 w-5" />
                </span>
              </div>
              <h2 className="mt-6 text-base font-semibold text-ink-950">Listening for the first words</h2>
              <p className="mt-1.5 max-w-xs text-sm leading-6 text-slate-500">
                Keep the conversation going. Speakers and timestamps will appear here as the
                transcript streams.
              </p>
            </div>
          ) : (
            <div className="flex-1 px-5 py-5">
              <TranscriptPanel
                segments={segments}
                interim={interim}
                autoScroll
                className="max-h-[calc(100vh-21rem)] min-h-[360px] pr-1"
                emptyState={
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
                    <SoundBars className="text-brand-400" />
                    <p className="mt-4 text-sm font-medium text-slate-600">Listening…</p>
                    <p className="mt-1 text-xs text-slate-400">
                      The live transcript will appear here.
                    </p>
                  </div>
                }
              />
            </div>
          )}

          {isRecording && (
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
              <div className="flex items-center gap-2.5 text-xs text-slate-500">
                <SoundBars className="text-brand-500" />
                <span className="hidden sm:inline">Speakers and timestamps update live</span>
                <span className="sm:hidden">Listening</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleStop()}
                isLoading={isStopping}
                leftIcon={!isStopping ? <Square className="h-3 w-3 fill-current" /> : undefined}
              >
                Stop
              </Button>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">Session</h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-slate-500">
                  <Mic className="h-3.5 w-3.5" />
                  Source
                </dt>
                <dd className="font-medium text-ink-900">{sourceLabel(meeting.source)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Consent
                </dt>
                <dd className="inline-flex items-center gap-1 font-medium text-emerald-700">
                  <Check className="h-3 w-3" />
                  Confirmed
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-slate-500">
                  {socketState === "connected" ? (
                    <Wifi className="h-3.5 w-3.5" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" />
                  )}
                  Connection
                </dt>
                <dd className="font-medium text-ink-900">{SOCKET_LABELS[socketState]}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-slate-500">
                  <Clock3 className="h-3.5 w-3.5" />
                  Elapsed
                </dt>
                <dd className="font-mono text-[11px] tabular-nums text-ink-900">
                  {formatTimer(elapsedMs)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink-900">Speakers</h2>
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-slate-200">
                <Users className="h-3.5 w-3.5" />
              </span>
            </div>
            {speakers.length === 0 ? (
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Speaker labels appear here as the diarized transcript streams.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {speakers.map((speaker) => {
                  const isActive = speaker === activeSpeaker && isRecording;
                  return (
                    <li
                      key={speaker}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2"
                    >
                      <SpeakerAvatar speaker={speaker} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink-900">
                        {speaker}
                      </span>
                      {isActive && (
                        <span className="flex items-center gap-1 text-[10px] font-semibold text-brand-600">
                          <SoundBars className="h-3 text-brand-500" />
                          Speaking
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <LockKeyhole className="h-3.5 w-3.5 text-emerald-500" />
              Privacy
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-600">
              Audio is streamed only for transcription. No raw audio or video is stored, and only
              the finalized transcript and notes are saved.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
