import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Link, useParams } from "react-router";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { useReportBar } from "../components/ReportBar";
import { fullDate, PriorityLabel, StatusPill, timeAgo } from "../components/TicketBadges";
import {
  label,
  type Comment,
  type Status,
  type Technician,
  type Ticket,
  type TicketWithComments,
} from "../types";

type State =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; ticket: TicketWithComments };

export default function TicketDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const isIt = user?.role === "admin";
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    const ticketId = Number(id);
    if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
      setState({ kind: "not-found" });
      return;
    }
    setState({ kind: "loading" });
    api
      .getTicket(ticketId)
      .then((ticket) => setState({ kind: "ready", ticket }))
      .catch((err: Error) =>
        setState(
          err instanceof ApiError && err.status === 404
            ? { kind: "not-found" }
            : { kind: "error", message: err.message },
        ),
      );
  }, [id]);

  useEffect(load, [load]);

  // swap in the ticket's new status/times but keep the comments we already have
  function handleTicketChanged(updated: Ticket) {
    setState((current) =>
      current.kind === "ready"
        ? { kind: "ready", ticket: { ...current.ticket, ...updated } }
        : current,
    );
  }

  // show a new update right away, without reloading the whole ticket
  function handleCommentAdded(comment: Comment) {
    setState((current) =>
      current.kind === "ready"
        ? {
            kind: "ready",
            ticket: {
              ...current.ticket,
              comments: [...current.ticket.comments, comment],
              updatedAt: comment.createdAt,
            },
          }
        : current,
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="eyebrow inline-flex min-h-10 items-center gap-2 text-mist transition hover:text-signal"
        >
          <span aria-hidden="true">←</span> {isIt ? "All tickets" : "Your tickets"}
        </Link>
        {state.kind === "ready" && <TicketTools ticket={state.ticket} />}
      </div>

      {state.kind === "loading" && (
        <div aria-label="Loading ticket" className="mt-10 space-y-4">
          <div className="h-4 w-40 rounded bg-white/[0.06] motion-safe:animate-pulse" />
          <div className="h-14 w-3/4 rounded-xl bg-white/[0.06] motion-safe:animate-pulse" />
          <div className="h-48 rounded-2xl bg-white/[0.04] motion-safe:animate-pulse" />
        </div>
      )}

      {state.kind === "not-found" && (
        <div className="mt-12">
          <h1 className="font-display text-5xl leading-[0.9] font-bold tracking-tight uppercase sm:text-7xl">
            Ticket not found<span className="text-signal">.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-mist">
            There's no ticket #{id} that you can see. It may belong to someone else, or the link has a typo.
          </p>
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-12">
          <p className="font-display text-3xl font-semibold">Couldn't load this ticket.</p>
          <p className="mt-2 text-mist">{state.message}</p>
          <button
            type="button"
            onClick={load}
            className="eyebrow mt-5 rounded-full border border-white/15 px-4 py-2 text-cream transition hover:border-signal hover:text-signal"
          >
            Try again
          </button>
        </div>
      )}

      {state.kind === "ready" && (
        <TicketView
          ticket={state.ticket}
          canChangeStatus={isIt}
          onCommentAdded={handleCommentAdded}
          onTicketChanged={handleTicketChanged}
        />
      )}
    </main>
  );
}

function TicketView({
  ticket,
  canChangeStatus,
  onCommentAdded,
  onTicketChanged,
}: {
  ticket: TicketWithComments;
  canChangeStatus: boolean;
  onCommentAdded: (comment: Comment) => void;
  onTicketChanged: (ticket: Ticket) => void;
}) {
  return (
    <>
      <header className="mt-8 motion-safe:animate-rise">
        <p className="eyebrow text-mist">
          #{ticket.id} · {label(ticket.category)}
        </p>
        <h1 className="mt-3 max-w-4xl font-display text-4xl leading-[1.05] font-bold tracking-tight sm:text-6xl">
          {ticket.title}
        </h1>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <StatusPill status={ticket.status} />
          <PriorityLabel priority={ticket.priority} />
          <span className="text-sm text-mist">
            Opened {timeAgo(ticket.createdAt)} by {ticket.requesterName}
          </span>
        </div>

        <StatusTrack status={ticket.status} />
        {canChangeStatus && <StatusActions ticket={ticket} onChanged={onTicketChanged} />}
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          <section
            aria-labelledby="details-heading"
            className="rounded-2xl border border-white/10 bg-ink-800/60 p-6 backdrop-blur motion-safe:animate-rise [animation-delay:90ms] sm:p-8"
          >
            <h2 id="details-heading" className="eyebrow text-mist">
              What's going on
            </h2>
            <p className="mt-4 text-lg leading-relaxed whitespace-pre-wrap text-cream">
              {ticket.description}
            </p>
          </section>

          <section
            aria-labelledby="updates-heading"
            className="motion-safe:animate-rise [animation-delay:180ms]"
          >
            <h2 id="updates-heading" className="eyebrow text-mist">
              Updates · {ticket.comments.length}
            </h2>
            {ticket.comments.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-white/10 p-6 text-mist">
                No updates yet. The IT team will post here as they work on it.
              </p>
            ) : (
              <ol className="mt-4 space-y-4">
                {ticket.comments.map((comment) => (
                  <CommentItem key={comment.id} comment={comment} />
                ))}
              </ol>
            )}

            <ReplyBox ticketId={ticket.id} onAdded={onCommentAdded} />
          </section>
        </div>

        <aside
          aria-label="Ticket info"
          className="h-fit rounded-2xl border border-white/10 bg-ink-800/60 p-6 backdrop-blur motion-safe:animate-rise [animation-delay:240ms]"
        >
          <h2 className="eyebrow text-mist">Ticket info</h2>
          <dl className="mt-4 divide-y divide-white/5 text-sm">
            <Info term="Category">{label(ticket.category)}</Info>
            {ticket.assetName && (
              <Info term="Device">
                {canChangeStatus ? (
                  <Link to={`/assets/${ticket.assetId}`} className="text-signal-soft underline-offset-4 hover:text-cream hover:underline">
                    {ticket.assetName}
                  </Link>
                ) : (
                  ticket.assetName
                )}
              </Info>
            )}
            <Info term="Reported by">{ticket.requesterName}</Info>
            <Info term="Assigned to">
              {canChangeStatus ? (
                <AssignPicker ticket={ticket} onChanged={onTicketChanged} />
              ) : (
                (ticket.assigneeName ?? <span className="text-signal-soft">Unassigned</span>)
              )}
            </Info>
            <Info term="Opened">{fullDate(ticket.createdAt)}</Info>
            <Info term="Last update">{timeAgo(ticket.updatedAt)}</Info>
            {ticket.resolvedAt && <Info term="Resolved">{fullDate(ticket.resolvedAt)}</Info>}
          </dl>
        </aside>
      </div>
    </>
  );
}

function CommentItem({ comment }: { comment: Comment }) {
  const isIt = comment.authorRole === "admin";
  const initials = comment.authorName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <li className="flex gap-4 rounded-2xl border border-white/10 bg-ink-800/40 p-5 motion-safe:animate-rise">
      <span
        aria-hidden="true"
        className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${
          isIt ? "bg-signal-strong text-white" : "bg-white/10 text-cream"
        }`}
      >
        {initials}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-cream">{comment.authorName}</span>
          {isIt && (
            <span className="eyebrow rounded-full bg-signal/15 px-2 py-0.5 text-[9px] text-signal">
              IT team
            </span>
          )}
          <span className="text-mist">· {timeAgo(comment.createdAt)}</span>
        </p>
        <p className="mt-2 whitespace-pre-wrap text-cream/90">{comment.body}</p>
      </div>
    </li>
  );
}

function Info({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <dt className="text-mist">{term}</dt>
      <dd className="text-right text-cream">{children}</dd>
    </div>
  );
}

const STEPS: { key: Status; title: string }[] = [
  { key: "open", title: "Reported" },
  { key: "in_progress", title: "In progress" },
  { key: "resolved", title: "Resolved" },
];

// where the ticket is in its life: reported -> in progress -> resolved
function StatusTrack({ status }: { status: Status }) {
  // a closed ticket counts as past the last step
  const current = status === "closed" ? STEPS.length : STEPS.findIndex((s) => s.key === status);

  return (
    <ol aria-label="Ticket progress" className="mt-8 grid max-w-3xl grid-cols-3">
      {STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step.key} aria-current={active ? "step" : undefined} className="relative">
            {/* line to the next step */}
            {i < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className={`absolute top-[7px] left-4 h-px w-[calc(100%-1rem)] transition-colors duration-700 ${
                  done ? "bg-signal" : "bg-white/10"
                }`}
              />
            )}
            <span className="relative flex size-4 items-center justify-center">
              {active && (
                <span className="absolute inline-flex size-full rounded-full bg-signal/50 motion-safe:animate-ping" />
              )}
              <span
                className={`relative size-3 rounded-full border-2 transition-all duration-500 ${
                  done
                    ? "border-signal bg-signal"
                    : active
                      ? "border-signal bg-ink-900 shadow-[0_0_12px] shadow-signal"
                      : "border-white/20 bg-ink-900"
                }`}
              />
            </span>
            <p className={`eyebrow mt-3 text-[10px] ${done || active ? "text-cream" : "text-mist/60"}`}>
              {step.title}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function ReplyBox({
  ticketId,
  onAdded,
}: {
  ticketId: number;
  onAdded: (comment: Comment) => void;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  async function post(event?: FormEvent) {
    event?.preventDefault();
    if (!body.trim()) {
      setError("Write something first");
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const comment = await api.addComment(ticketId, body);
      setBody("");
      onAdded(comment);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.body ?? err.message) : (err as Error).message);
    } finally {
      setPosting(false);
    }
  }

  // cmd+enter (mac) or ctrl+enter posts, like most chat apps
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) post();
  }

  return (
    <form onSubmit={post} className="mt-4">
      <label htmlFor="reply" className="sr-only">
        Add an update
      </label>
      <textarea
        id="reply"
        rows={3}
        maxLength={5000}
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Add an update or more details…"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "reply-error" : undefined}
        className="block w-full resize-y rounded-2xl border border-white/10 bg-ink-900/80 px-5 py-4 text-cream placeholder:text-mist/50 transition focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/30"
      />
      <div className="mt-3 flex items-center justify-between gap-4">
        <p id="reply-error" className="text-sm text-urgent" role={error ? "alert" : undefined}>
          {error ?? <span className="text-xs text-mist/60">⌘ + Enter to post</span>}
        </p>
        <button
          type="submit"
          disabled={posting}
          className="shrink-0 rounded-full bg-signal-strong px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-6px] shadow-signal transition hover:bg-signal disabled:opacity-60"
        >
          {posting ? "Posting…" : "Post update"}
        </button>
      </div>
    </form>
  );
}

// what you can do next from each status. the first action is the main one.
// only the IT team sees these (the api also refuses status changes from employees)
const NEXT_STEPS: Record<Status, { to: Status; text: string }[]> = {
  open: [
    { to: "in_progress", text: "Start working on it" },
    { to: "resolved", text: "Mark resolved" },
  ],
  in_progress: [
    { to: "resolved", text: "Mark resolved" },
    { to: "open", text: "Move back to open" },
  ],
  resolved: [
    { to: "closed", text: "Close ticket" },
    { to: "open", text: "Reopen" },
  ],
  closed: [{ to: "open", text: "Reopen" }],
};

function StatusActions({
  ticket,
  onChanged,
}: {
  ticket: Ticket;
  onChanged: (ticket: Ticket) => void;
}) {
  const [saving, setSaving] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [primary, ...others] = NEXT_STEPS[ticket.status];
  // a closed ticket's only option (reopen) shouldn't look like the main call to action
  const showPrimary = ticket.status !== "closed";

  async function change(to: Status) {
    setSaving(to);
    setError(null);
    try {
      onChanged(await api.updateStatus(ticket.id, to));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mt-8 flex flex-wrap items-center gap-3">
      {showPrimary && (
        <button
          type="button"
          onClick={() => change(primary.to)}
          disabled={saving !== null}
          className="rounded-full bg-signal-strong px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-6px] shadow-signal transition hover:bg-signal disabled:opacity-60"
        >
          {saving === primary.to ? "Saving…" : primary.text}
        </button>
      )}
      {(showPrimary ? others : [primary]).map((step) => (
        <button
          key={step.to}
          type="button"
          onClick={() => change(step.to)}
          disabled={saving !== null}
          className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-cream transition hover:border-signal hover:text-signal-soft disabled:opacity-60"
        >
          {saving === step.to ? "Saving…" : step.text}
        </button>
      ))}
      {ticket.status === "closed" && (
        <span className="text-sm text-mist">This ticket is closed.</span>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-urgent">
          {error}
        </p>
      )}
    </div>
  );
}

const toolClass =
  "inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 text-sm text-cream transition hover:border-signal-soft hover:bg-signal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50";

// top right of a ticket: start a new report based on this one, or copy a link to it
function TicketTools({ ticket }: { ticket: Ticket }) {
  const { fill } = useReportBar();
  const [copied, setCopied] = useState(false);

  // problems come back (the same Wi-Fi, the same printer), so this fills the report bar
  // with the same category and priority, and mentions this ticket so IT sees the earlier fix
  function reportSimilar() {
    fill({
      category: ticket.category,
      priority: ticket.priority,
      assetId: ticket.assetId,
      text: `${ticket.title}, again. Same problem as #${ticket.id}.\n`,
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tickets/${ticket.id}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // some browsers block the clipboard; the address bar still has the link
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={reportSimilar} className={`${toolClass} px-4`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.6M20 4v4.6h-4.6M20 12a8 8 0 0 1-13.7 5.7L4 15.4M4 20v-4.6h4.6" />
        </svg>
        Report a similar issue
      </button>
      <button
        type="button"
        onClick={copyLink}
        aria-label={copied ? "Link copied" : "Copy link to this ticket"}
        title="Copy link"
        className={`${toolClass} justify-center px-3 ${copied ? "border-emerald-400/50 text-emerald-300" : ""}`}
      >
        {copied ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12 5 5L20 7" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </svg>
        )}
        <span aria-live="polite" className="sr-only">
          {copied ? "Link copied" : ""}
        </span>
      </button>
    </div>
  );
}

// IT only: pick who's working on this ticket. saves as soon as you choose.
function AssignPicker({ ticket, onChanged }: { ticket: Ticket; onChanged: (ticket: Ticket) => void }) {
  const [team, setTeam] = useState<Technician[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .listTechnicians()
      .then((people) => !cancelled && setTeam(people))
      .catch(() => !cancelled && setNote({ text: "Couldn't load the IT team", error: true }));
    return () => {
      cancelled = true;
    };
  }, []);

  // the "saved" note fades after a moment
  useEffect(() => {
    if (!note || note.error) return;
    const timer = setTimeout(() => setNote(null), 2000);
    return () => clearTimeout(timer);
  }, [note]);

  async function choose(value: string) {
    setSaving(true);
    setNote(null);
    try {
      onChanged(await api.assign(ticket.id, value === "" ? null : Number(value)));
      setNote({ text: "Saved", error: false });
    } catch (err) {
      setNote({ text: (err as Error).message, error: true });
    } finally {
      setSaving(false);
    }
  }

  // the current assignee might not be on the list (e.g. they're not an admin any more)
  const options = team ?? [];
  const missing = ticket.assigneeId !== null && !options.some((p) => p.id === ticket.assigneeId);

  return (
    <span className="flex flex-col items-end gap-1">
      <label className="relative inline-flex items-center">
        <span className="sr-only">Assigned to</span>
        <select
          value={ticket.assigneeId ?? ""}
          onChange={(e) => choose(e.target.value)}
          disabled={saving || team === null}
          className={`min-h-9 max-w-44 cursor-pointer appearance-none truncate rounded-lg border border-white/10 bg-ink-900/60 py-1 pr-7 pl-3 text-right transition hover:border-signal-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 disabled:opacity-60 ${
            ticket.assigneeId === null ? "text-signal-soft" : "text-cream"
          }`}
        >
          <option value="" className="bg-ink-800 text-cream">
            Unassigned
          </option>
          {missing && (
            <option value={ticket.assigneeId ?? ""} className="bg-ink-800 text-cream">
              {ticket.assigneeName}
            </option>
          )}
          {options.map((person) => (
            <option key={person.id} value={person.id} className="bg-ink-800 text-cream">
              {person.name}
            </option>
          ))}
        </select>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute right-2.5 text-mist">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </label>
      <span role="status" className={`text-xs ${note?.error ? "text-urgent" : "text-emerald-300"}`}>
        {saving ? "Saving…" : note?.text}
      </span>
    </span>
  );
}
