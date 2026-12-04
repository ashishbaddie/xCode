import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Headphones,
  Mic,
  MonitorUp,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import type { AudioSource } from "@meetbrief/shared";
import { Button } from "../components/Button";
import { PreviewBadge } from "../components/PreviewBadge";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { getErrorMessage } from "../lib/api";
import { cn } from "../lib/cn";
import { useMeetingStore } from "../stores/meetingStore";

const SOURCE_OPTIONS: Array<{
  value: AudioSource;
  title: string;
  description: string;
  icon: typeof Mic;
  detail: string;
}> = [
  {
    value: "mic",
    title: "Microphone",
    description: "Capture the room, your laptop mic or a headset.",
    icon: Mic,
    detail: "Best for in-person and hybrid conversations",
  },
  {
    value: "tab",
    title: "Browser tab",
    description: "Share audio from a call already playing in a tab.",
    icon: MonitorUp,
    detail: "Choose “Share tab audio” and allow microphone access",
  },
];

const nextSteps = [
  {
    title: "Private workspace session",
    body: "Your meeting is scoped to this server-issued workspace.",
    icon: ShieldCheck,
  },
  {
    title: "Consent before capture",
    body: "Nothing is requested until you confirm and start.",
    icon: Check,
  },
  {
    title: "Live transcript",
    body: "Follow speakers and timestamps while the meeting runs.",
    icon: Headphones,
  },
  {
    title: "Notes when you stop",
    body: "Summary, decisions and action items are generated automatically.",
    icon: Sparkles,
  },
];

export const NewMeetingPage = () => {
  useDocumentTitle("New meeting");

  const navigate = useNavigate();
  const createMeeting = useMeetingStore((state) => state.createMeeting);
  const isCreating = useMeetingStore((state) => state.isCreating);

  const [title, setTitle] = useState("");
  const [source, setSource] = useState<AudioSource>("mic");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const trimmedTitle = title.trim();

    if (trimmedTitle.length === 0) {
      setValidationError("Add a title so you can find this meeting later.");
      return;
    }

    if (!consentAccepted) {
      setValidationError("Confirm that everyone has been informed and consents to recording.");
      return;
    }

    setValidationError(null);

    try {
      const meeting = await createMeeting({
        title: trimmedTitle,
        source,
        consentAccepted: true,
      });
      navigate(`/meetings/${meeting.id}/live`);
    } catch (error) {
      setValidationError(getErrorMessage(error));
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <header>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-ink-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to overview
        </Link>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            New recording
          </p>
          <PreviewBadge />
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.035em] text-ink-950 sm:text-4xl">
          Set up a meeting
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
          Choose how you want to capture the conversation. You will confirm consent again before
          recording starts.
        </p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7"
        >
          <div>
            <label
              htmlFor="meeting-title"
              className="text-[13px] font-semibold text-ink-900"
            >
              Meeting title
            </label>
            <p className="mt-1 text-xs text-slate-500">
              A clear title makes the notes easier to find later.
            </p>
            <input
              id="meeting-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (validationError) {
                  setValidationError(null);
                }
              }}
              placeholder="e.g. Product roadmap sync"
              maxLength={120}
              autoFocus
              className="mt-3 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-ink-900 shadow-sm outline-none transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
            />
          </div>

          <fieldset className="mt-7">
            <legend className="text-[13px] font-semibold text-ink-900">Audio source</legend>
            <p className="mt-1 text-xs text-slate-500">
              Both modes are captured independently. Combined capture is not part of this stage.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {SOURCE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = source === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSource(option.value)}
                    className={cn(
                      "relative rounded-xl border p-4 text-left transition-all",
                      selected
                        ? "border-brand-500 bg-brand-50/60 shadow-sm ring-1 ring-brand-500"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 place-items-center rounded-lg ring-1",
                        selected
                          ? "bg-white text-brand-600 ring-brand-200"
                          : "bg-slate-50 text-slate-500 ring-slate-200",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink-900">{option.title}</span>
                      {selected && (
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      {option.description}
                    </span>
                    <span className="mt-2.5 block border-t border-slate-100 pt-2.5 text-[10px] font-medium text-slate-400">
                      {option.detail}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-7">
            <label
              className={cn(
                "flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors",
                consentAccepted
                  ? "border-emerald-200 bg-emerald-50/60"
                  : "border-slate-200 bg-slate-50/60 hover:border-slate-300",
              )}
            >
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(event) => {
                  setConsentAccepted(event.target.checked);
                  if (validationError) {
                    setValidationError(null);
                  }
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600"
              />
              <span>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Consent confirmed
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-600">
                  I have informed everyone in the meeting and they consent to being recorded and
                  transcribed.
                </span>
              </span>
            </label>
          </div>

          {validationError && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
            >
              {validationError}
            </p>
          )}

          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-slate-400">
              Your browser will request audio access only after you start the recording.
            </p>
            <Button
              type="submit"
              variant="brand"
              size="lg"
              isLoading={isCreating}
              leftIcon={!isCreating ? <ArrowRight className="h-4 w-4" /> : undefined}
              className="w-full sm:w-auto"
            >
              Continue to recording
            </Button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-semibold text-ink-900">What happens next</h2>
            </div>
            <ol className="mt-4 space-y-4">
              {nextSteps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex gap-3">
                    <span className="relative mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500">
                      <Icon className="h-3.5 w-3.5" />
                      {index < nextSteps.length - 1 && (
                        <span className="absolute left-1/2 top-full h-4 w-px -translate-x-1/2 bg-slate-200" />
                      )}
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-ink-900">{step.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-slate-500">{step.body}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Privacy
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-600">
              Audio is streamed only for transcription. MeetBrief does not retain raw audio or video,
              and the public share page never exposes the transcript.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500 ring-1 ring-inset ring-slate-200">
              <Square className="h-3 w-3 text-rose-500" />
              A visible recording indicator stays on while capturing.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
