import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export const NotFoundPage = () => {
  useDocumentTitle("Page not found");

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-400 shadow-card">
        <Compass className="h-7 w-7" />
      </span>
      <p className="mt-6 font-mono text-xs font-semibold tracking-[0.18em] text-brand-600">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink-950">
        This page does not exist
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
        The link may be outdated, or the page may have moved. Your meeting notes are still available
        from the overview.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-ink-950 px-4 text-sm font-medium text-white transition-colors hover:bg-ink-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to overview
      </Link>
    </div>
  );
};
