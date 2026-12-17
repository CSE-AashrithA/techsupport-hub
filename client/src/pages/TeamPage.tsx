import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import type { TeamMember } from "../types";

// the IT team's view of every account: who's who, who's busy, and who's on the IT team.
// admins can move people between employee and IT admin here (but never themselves).

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; people: TeamMember[] };

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const joined = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

export default function TeamPage() {
  const { user } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [find, setFind] = useState("");
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const load = useCallback(() => {
    api
      .listUsers()
      .then((people) => setState({ kind: "ready", people }))
      .catch((err: Error) => setState({ kind: "error", message: err.message }));
  }, []);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [load, user?.role]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const showToast = useCallback((text: string) => {
    setToast({ text, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const replace = useCallback((updated: TeamMember) => {
    setState((current) =>
      current.kind === "ready"
        ? { kind: "ready", people: current.people.map((p) => (p.id === updated.id ? updated : p)) }
        : current,
    );
  }, []);

  // the team page is for the IT team only
  if (user?.role !== "admin") return <Navigate to="/" replace />;

  const people = state.kind === "ready" ? state.people : [];
  const needle = find.trim().toLowerCase();
  const shown = people.filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle));
  const itCount = people.filter((p) => p.role === "admin").length;

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6 motion-safe:animate-rise">
        <div>
          <h1 className="font-display text-5xl leading-none font-bold tracking-tight sm:text-6xl">
            Team<span className="text-signal">.</span>
          </h1>
          <p className="mt-3 min-h-6 text-mist">
            {state.kind === "ready" &&
              `${people.length} ${people.length === 1 ? "person" : "people"} · ${itCount} on the IT team`}
          </p>
        </div>
        <label className="flex min-h-10 w-full items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.03] px-4 transition focus-within:border-signal-soft/60 sm:w-72">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="text-mist">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Find a person</span>
          <input
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder="Find a person…"
            className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-mist/60 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-8 motion-safe:animate-rise [animation-delay:100ms]" aria-busy={state.kind === "loading"}>
        {state.kind === "loading" && (
          <div aria-hidden="true" className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-20 rounded-[20px]" />
            ))}
          </div>
        )}

        {state.kind === "error" && (
          <div className="rounded-[20px] border border-white/10 bg-ink-800/60 p-8">
            <p className="font-display text-2xl font-semibold">Couldn't load the team.</p>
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
          <>
            {/* column labels, only on wide screens where the rows line up as a table */}
            <div aria-hidden="true" className="eyebrow mb-3 hidden grid-cols-[minmax(0,1fr)_7rem_7rem_15rem] gap-4 px-5 text-[10px] text-mist lg:grid">
              <span>Person</span>
              <span className="text-right">Reported</span>
              <span className="text-right">Working on</span>
              <span className="text-right">Role</span>
            </div>
            {shown.length === 0 ? (
              <p className="rounded-[20px] border border-dashed border-white/10 p-6 text-mist">Nobody matches “{find.trim()}”.</p>
            ) : (
              <ul className="space-y-3">
                {shown.map((person) => (
                  <PersonRow key={person.id} person={person} isMe={person.id === user.id} onChanged={replace} onToast={showToast} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {toast && (
        <div
          key={toast.key}
          role="status"
          className="fixed inset-x-0 bottom-60 z-50 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-full bg-cream px-4 py-2.5 text-sm font-medium text-ink-900 shadow-[0_16px_40px_-12px_black] motion-safe:animate-rise md:left-[72px]"
        >
          {toast.text}
        </div>
      )}
    </main>
  );
}

function PersonRow({
  person,
  isMe,
  onChanged,
  onToast,
}: {
  person: TeamMember;
  isMe: boolean;
  onChanged: (person: TeamMember) => void;
  onToast: (text: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  // demoting someone who's working on tickets asks first, since those tickets go back to the queue
  const [confirming, setConfirming] = useState(false);
  const isIt = person.role === "admin";
  const first = person.name.split(" ")[0];

  async function setRole(role: TeamMember["role"]) {
    setConfirming(false);
    setSaving(true);
    try {
      const updated = await api.setRole(person.id, role);
      onChanged(updated);
      onToast(
        role === "admin"
          ? `${first} is on the IT team now`
          : updated.releasedTickets > 0
            ? `${first} is an employee now · ${updated.releasedTickets} ${updated.releasedTickets === 1 ? "ticket" : "tickets"} back in the queue`
            : `${first} is an employee now`,
      );
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function choose(role: TeamMember["role"]) {
    if (role === person.role || saving) return;
    if (role === "employee" && person.active > 0) setConfirming(true);
    else setRole(role);
  }

  return (
    <li className="rounded-[20px] border border-white/[0.08] bg-ink-800/70 p-4 sm:px-5">
      <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_7rem_7rem_15rem]">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            aria-hidden="true"
            className={`grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold ${
              isIt ? "bg-signal-strong text-white" : "bg-white/10 text-cream"
            }`}
          >
            {initials(person.name)}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium text-cream">
              <span className="truncate">{person.name}</span>
              {isMe && <span className="eyebrow rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-mist">You</span>}
            </p>
            <p className="truncate text-sm text-mist">
              {person.email} · joined {joined(person.createdAt)}
            </p>
          </div>
        </div>

        {/* on small screens the two counts sit together on one line */}
        <p className="text-sm text-mist sm:hidden">
          {person.reported} reported · {person.active} working on
        </p>
        <p className="hidden text-right tabular-nums text-cream lg:block">{person.reported}</p>
        <p className={`hidden text-right tabular-nums lg:block ${person.active > 0 ? "text-cream" : "text-mist/60"}`}>
          {isIt || person.active > 0 ? person.active : "–"}
        </p>

        <div className="flex justify-start sm:justify-end">
          <div
            role="radiogroup"
            aria-label={`${person.name}'s role`}
            aria-disabled={isMe || undefined}
            title={isMe ? "You can't change your own role" : undefined}
            className={`flex rounded-full border border-white/10 bg-ink-900/60 p-1 ${isMe ? "opacity-60" : ""}`}
          >
            {(["employee", "admin"] as const).map((role) => (
              <button
                key={role}
                type="button"
                role="radio"
                aria-checked={person.role === role}
                disabled={isMe || saving}
                onClick={() => choose(role)}
                className={`min-h-8 rounded-full px-3.5 text-sm whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 disabled:cursor-not-allowed ${
                  person.role === role
                    ? role === "admin"
                      ? "bg-signal-strong font-semibold text-white"
                      : "bg-white/15 font-semibold text-cream"
                    : "text-mist enabled:hover:text-cream"
                }`}
              >
                {role === "admin" ? "IT admin" : "Employee"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {confirming && (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm">
          <span className="text-cream">
            {first} is working on {person.active} unfinished {person.active === 1 ? "ticket" : "tickets"}.{" "}
            {person.active === 1 ? "It goes" : "They go"} back to the queue as unassigned.
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-9 rounded-full border border-white/15 px-4 text-mist transition hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setRole("employee")}
              className="min-h-9 rounded-full bg-signal-strong px-4 font-semibold text-white transition hover:bg-signal"
            >
              Make {first} an employee
            </button>
          </span>
        </div>
      )}
    </li>
  );
}
