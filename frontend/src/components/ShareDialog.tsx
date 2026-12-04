import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Link2 } from "lucide-react";
import { copyText } from "../lib/clipboard";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
  meetingTitle: string;
}

export const ShareDialog = ({ open, onClose, shareUrl, meetingTitle }: ShareDialogProps) => {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (open) {
      setCopyState("idle");
    }
  }, [open, shareUrl]);

  const handleCopy = async (): Promise<void> => {
    const copied = await copyText(shareUrl);
    setCopyState(copied ? "copied" : "failed");
  };

  const handleOpen = (): void => {
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share meeting notes"
      description={`Anyone with this link can read the notes from “${meetingTitle}”. They cannot edit anything or open the private transcript.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
          <Button variant="primary" onClick={handleOpen} leftIcon={<ExternalLink className="h-4 w-4" />}>
            Open share page
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-1.5">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <Link2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              readOnly
              value={shareUrl}
              aria-label="Public share URL"
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-600 outline-none"
              onFocus={(event) => event.currentTarget.select()}
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-ink-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-ink-900"
            >
              {copyState === "copied" ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </>
              )}
            </button>
          </div>
        </div>

        {copyState === "failed" && (
          <p className="text-sm text-rose-600">
            The link could not be copied automatically. Select the URL and copy it manually.
          </p>
        )}

        <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/70 p-4">
          <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-brand-600 shadow-sm">
            <ExternalLink className="h-3.5 w-3.5" />
          </div>
          <div>
            <p className="text-sm font-medium text-ink-900">Read-only by design</p>
            <p className="mt-0.5 text-xs leading-5 text-slate-600">
              The public page returns notes and meeting metadata only. Raw audio and the private
              transcript are never exposed.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
};
