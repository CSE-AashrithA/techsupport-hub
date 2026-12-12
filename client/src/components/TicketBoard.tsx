import { useState, type FocusEvent } from "react";
import { Link } from "react-router";
import { api } from "../api";
import { PRIORITIES, label, type Priority, type Status, type Ticket } from "../types";
import { PriorityLabel, timeAgo } from "./TicketBadges";

// tickets as cards in three columns by status (open -> in progress -> resolved)

const COLUMNS: { title: string; statuses: Status[]; dot: string }[] = [
  { title: "Open", statuses: ["open"], dot: "bg-sky-400" },
  { title: "In progress", statuses: ["in_progress"], dot: "bg-amber-300" },
  { title: "Resolved", statuses: ["resolved", "closed"], dot: "bg-emerald-400" },
];

const PRIORITY_DOT: Record<Priority, string> = {
  low: "bg-mist",
  medium: "bg-sky-300",
  high: "bg-amber-300",
  urgent: "bg-urgent",
};

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// quick actions IT gets on each card (employees don't get any)
export interface CardActions {
  myId: number;
  // a ticket came back changed from the api
  onChanged: (ticket: Ticket) => void;
  // a short confirmation like "#12 is assigned to you"
  onToast: (text: string) => void;
}

interface TicketBoardProps {
  tickets: Ticket[];
  // admins see who reported each ticket; employees only ever see their own
  showRequester: boolean;
  // this ticket gets a short glow so you can spot it (e.g. one you just sent)
  highlightId?: number | null;
  actions?: CardActions;
}

export function TicketBoard({ tickets, showRequester, highlightId = null, actions }: TicketBoardProps) {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {COLUMNS.map((column) => {
        const items = tickets.filter((t) => column.statuses.includes(t.status));
        return (
          <section key={column.title} aria-label={`${column.title}, ${items.length}`} className="flex min-w-0 flex-col gap-3">
            <h2 className="eyebrow flex items-center gap-2.5 text-mist">
              <span aria-hidden="true" className={`size-2 rounded-full ${column.dot}`} />
              {column.title}
              <span className="text-mist/60">{items.length}</span>
            </h2>

            {items.length === 0 ? (
              <p className="rounded-[20px] border border-dashed border-white/10 p-5 text-sm text-mist">Nothing here.</p>
            ) : (
              items.map((t) => (
                <TicketCard
                  key={t.id}
                  ticket={t}
                  showRequester={showRequester}
                  highlight={t.id === highlightId}
                  actions={actions}
                />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}

function TicketCard({
  ticket: t,
  showRequester,
  highlight,
  actions,
}: {
  ticket: Ticket;
  showRequester: boolean;
  highlight: boolean;
  actions?: CardActions;
}) {
  const done = t.status === "resolved" || t.status === "closed";
  // a just-sent ticket flashes purple; otherwise an urgent, unfinished one breathes a soft rose glow
  const animation = highlight
    ? "motion-safe:animate-flash"
    : t.priority === "urgent" && !done
      ? "border-urgent/30 motion-safe:animate-breathe"
      : "";

  return (
    <article
      className={`group relative rounded-[20px] border border-white/[0.08] bg-ink-800/70 p-[18px] transition duration-300 focus-within:z-20 focus-within:border-signal-soft/50 hover:z-20 hover:-translate-y-0.5 hover:border-signal-soft/45 ${animation}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="eyebrow text-[10px] text-mist">
          #{t.id} · {label(t.category)}
        </span>
        <PriorityLabel priority={t.priority} />
      </div>

      {/* the title is the link, and it stretches over the whole card so anywhere is clickable */}
      <Link
        to={`/tickets/${t.id}`}
        className="mt-2.5 block text-[17px] leading-snug font-semibold text-cream after:absolute after:inset-0 after:rounded-[20px] focus-visible:outline-none"
      >
        {t.title}
      </Link>

      <div className="mt-4 flex min-h-7 items-center justify-between gap-3 text-[13px] text-mist">
        <span className="min-w-0 truncate">
          {showRequester ? `${t.requesterName} · ${timeAgo(t.createdAt)}` : `Updated ${timeAgo(t.updatedAt)}`}
        </span>
        {t.assigneeName ? (
          <span className="flex shrink-0 items-center gap-2 text-cream">
            <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-signal/25 text-[10px] font-semibold text-signal-soft">
              {initials(t.assigneeName)}
            </span>
            {t.assigneeName}
          </span>
        ) : (
          <span className="shrink-0 text-signal-soft">{showRequester ? "Unassigned" : "Waiting for IT"}</span>
        )}
      </div>

      {actions && <QuickActions ticket={t} actions={actions} />}
    </article>
  );
}

const actionClass =
  "grid size-8 place-items-center rounded-[10px] text-mist transition hover:bg-signal/20 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 disabled:opacity-50";

// the little toolbar that slides in at the top right of a card on hover (always shown on touch screens)
function QuickActions({ ticket: t, actions }: { ticket: Ticket; actions: CardActions }) {
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const mine = t.assigneeId === actions.myId;

  async function run(work: () => Promise<Ticket>, done: (updated: Ticket) => string) {
    setBusy(true);
    try {
      const updated = await work();
      actions.onChanged(updated);
      actions.onToast(done(updated));
    } catch (err) {
      actions.onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function toggleMine() {
    run(
      () => api.assign(t.id, mine ? null : actions.myId),
      () => (mine ? `You're off #${t.id}` : `#${t.id} is assigned to you`),
    );
  }

  function setPriority(priority: Priority) {
    setMenuOpen(false);
    if (priority === t.priority) return;
    run(
      () => api.updatePriority(t.id, priority),
      () => `#${t.id} is now ${priority} priority`,
    );
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tickets/${t.id}`);
      actions.onToast(`Link to #${t.id} copied`);
    } catch {
      actions.onToast("Couldn't copy the link");
    }
  }

  // close the priority menu when focus leaves the toolbar
  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setMenuOpen(false);
  }

  return (
    <div
      role="group"
      aria-label={`Quick actions for ticket ${t.id}`}
      onBlur={handleBlur}
      onKeyDown={(e) => e.key === "Escape" && setMenuOpen(false)}
      className={`absolute top-2.5 right-2.5 z-10 flex gap-1 rounded-[14px] border border-white/10 bg-ink-900/95 p-1 shadow-[0_10px_30px_-10px_black] transition duration-200 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100 ${
        menuOpen ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
      }`}
    >
      <button
        type="button"
        onClick={toggleMine}
        disabled={busy}
        aria-label={mine ? `Unassign yourself from ticket ${t.id}` : `Assign ticket ${t.id} to me`}
        title={mine ? "Unassign me" : "Assign to me"}
        className={`${actionClass} ${mine ? "text-signal-soft" : ""}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="10" cy="8" r="3.5" />
          <path d="M3.5 20c.8-3.6 3.3-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9" />
          {mine ? <path d="M16 17h6" /> : <path d="M16 17l2 2 4-4" />}
        </svg>
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          disabled={busy}
          aria-label={`Change priority of ticket ${t.id}`}
          aria-haspopup="true"
          aria-expanded={menuOpen}
          title="Change priority"
          className={actionClass}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
          </svg>
        </button>
        {menuOpen && (
          <div className="absolute top-full right-0 mt-2 w-40 rounded-xl border border-white/10 bg-ink-800 p-1 shadow-[0_16px_40px_-12px_black]">
            {PRIORITIES.map((priority) => (
              <button
                key={priority}
                type="button"
                onClick={() => setPriority(priority)}
                aria-pressed={priority === t.priority}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-cream transition hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-none aria-pressed:text-signal-soft"
              >
                <span aria-hidden="true" className={`size-2 rounded-full ${PRIORITY_DOT[priority]}`} />
                {label(priority)}
                {priority === t.priority && <span className="ml-auto text-xs text-mist">current</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <button type="button" onClick={copyLink} aria-label={`Copy link to ticket ${t.id}`} title="Copy link" className={actionClass}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
      </button>
    </div>
  );
}

// placeholder cards with a light sweeping across them while the tickets load
export function TicketBoardSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-5 md:grid-cols-3">
      {COLUMNS.map((column) => (
        <div key={column.title} className="flex flex-col gap-3">
          <div className="skeleton h-4 w-28 rounded" />
          <div className="skeleton h-[118px] rounded-[20px]" />
          <div className="skeleton h-[118px] rounded-[20px]" />
        </div>
      ))}
    </div>
  );
}
