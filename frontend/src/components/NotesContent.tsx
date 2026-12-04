import type { ReactNode } from "react";
import type { MeetingNotes } from "@meetbrief/shared";
import {
  CheckCircle2,
  CircleDashed,
  Clock3,
  ListChecks,
  Sparkles,
  UserRound,
} from "lucide-react";
import { cn } from "../lib/cn";
import { formatDeadline } from "../lib/format";

interface NotesContentProps {
  notes: MeetingNotes;
  className?: string;
}

const SectionTitle = ({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex items-center gap-2">
    <span className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm">
      {icon}
    </span>
    <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-slate-500">
      {children}
    </h2>
  </div>
);

export const NotesContent = ({ notes, className }: NotesContentProps) => (
  <div className={cn("space-y-7", className)}>
    <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-brand-100/60 blur-3xl" />
      <div className="relative">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-600">
          <Sparkles className="h-3.5 w-3.5" />
          Summary
        </div>
        <p className="mt-3 text-[15px] leading-7 text-slate-700">{notes.summary}</p>
      </div>
    </section>

    <section>
      <SectionTitle icon={<ListChecks className="h-4 w-4" />}>Decisions</SectionTitle>
      {notes.decisions.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-400">
          No decisions were captured in this meeting.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {notes.decisions.map((decision, index) => (
            <li
              key={`${decision}-${index}`}
              className="flex gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <p className="text-sm leading-6 text-slate-700">{decision}</p>
            </li>
          ))}
        </ul>
      )}
    </section>

    <section>
      <SectionTitle icon={<CircleDashed className="h-4 w-4" />}>Action items</SectionTitle>
      {notes.actionItems.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-400">
          No action items were captured in this meeting.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {notes.actionItems.map((item, index) => (
            <li
              key={`${item.task}-${index}`}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm"
            >
              <div className="flex gap-3">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border border-slate-300 bg-slate-50">
                  <span className="h-1 w-1 rounded-full bg-slate-300" />
                </span>
                <p className="text-sm font-medium leading-6 text-slate-800">{item.task}</p>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-7">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                  <UserRound className="h-3 w-3 text-slate-400" />
                  {item.owner ?? "Unassigned"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                  <Clock3 className="h-3 w-3 text-slate-400" />
                  {formatDeadline(item.deadline)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  </div>
);
