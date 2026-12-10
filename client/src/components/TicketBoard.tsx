import { Link } from "react-router";
import { label, type Status, type Ticket } from "../types";
import { PriorityLabel, timeAgo } from "./TicketBadges";

// tickets as cards in three columns by status (open -> in progress -> resolved)

const COLUMNS: { title: string; statuses: Status[]; dot: string }[] = [
  { title: "Open", statuses: ["open"], dot: "bg-sky-400" },
  { title: "In progress", statuses: ["in_progress"], dot: "bg-amber-300" },
  { title: "Resolved", statuses: ["resolved", "closed"], dot: "bg-emerald-400" },
];

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

interface TicketBoardProps {
  tickets: Ticket[];
  // admins see who reported each ticket; employees only ever see their own
  showRequester: boolean;
  // this ticket gets a short glow so you can spot it (e.g. one you just sent)
  highlightId?: number | null;
}

export function TicketBoard({ tickets, showRequester, highlightId = null }: TicketBoardProps) {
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
                <TicketCard key={t.id} ticket={t} showRequester={showRequester} highlight={t.id === highlightId} />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}

function TicketCard({ ticket: t, showRequester, highlight }: { ticket: Ticket; showRequester: boolean; highlight: boolean }) {
  const done = t.status === "resolved" || t.status === "closed";
  // a just-sent ticket flashes purple; otherwise an urgent, unfinished one breathes a soft rose glow
  const animation = highlight
    ? "motion-safe:animate-flash"
    : t.priority === "urgent" && !done
      ? "border-urgent/30 motion-safe:animate-breathe"
      : "";

  return (
    <article
      className={`group relative rounded-[20px] border border-white/[0.08] bg-ink-800/70 p-[18px] transition duration-300 focus-within:border-signal-soft/50 hover:-translate-y-0.5 hover:border-signal-soft/45 ${animation}`}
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
    </article>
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
