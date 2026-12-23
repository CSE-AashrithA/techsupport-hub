import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import MyDevices from "../components/MyDevices";
import { useReportBar } from "../components/ReportBar";
import { TicketBoard, TicketBoardSkeleton } from "../components/TicketBoard";
import type { Ticket } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; tickets: Ticket[] };

type Filter = "all" | "mine" | "unassigned" | "urgent";

const FILTERS: { key: Filter; text: string }[] = [
  { key: "all", text: "All" },
  { key: "mine", text: "Mine" },
  { key: "unassigned", text: "Unassigned" },
  { key: "urgent", text: "Urgent" },
];

const isActive = (t: Ticket) => t.status === "open" || t.status === "in_progress";

export default function HomePage() {
  const { user } = useAuth();
  const isIt = user?.role === "admin";
  const { lastCreated } = useReportBar();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [filter, setFilter] = useState<Filter>("all");
  // the words typed in the search box at the top (it keeps them in the address as ?q=)
  const [params] = useSearchParams();
  const search = (params.get("q") ?? "").trim().toLowerCase().replace(/^#/, "");
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // a short message above the report bar, like "#12 is assigned to you"
  const showToast = useCallback((text: string) => {
    setToast({ text, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // swap in a ticket that came back changed (new assignee or priority)
  const replaceTicket = useCallback((updated: Ticket) => {
    setState((current) =>
      current.kind === "ready"
        ? { kind: "ready", tickets: current.tickets.map((t) => (t.id === updated.id ? updated : t)) }
        : current,
    );
  }, []);

  const load = useCallback(() => {
    // only show the loading placeholders the first time, not on every refresh
    setState((current) => (current.kind === "ready" ? current : { kind: "loading" }));
    api
      .listTickets()
      .then((tickets) => setState({ kind: "ready", tickets }))
      .catch((err: Error) => setState({ kind: "error", message: err.message }));
  }, []);

  useEffect(load, [load]);

  // a ticket was just sent from the report bar: reload so it shows up
  useEffect(() => {
    if (lastCreated) {
      setFilter("all");
      load();
    }
  }, [lastCreated, load]);

  const tickets = state.kind === "ready" ? state.tickets : [];
  const matchesSearch = (t: Ticket) =>
    !search ||
    t.title.toLowerCase().includes(search) ||
    String(t.id).includes(search) ||
    t.requesterName.toLowerCase().includes(search) ||
    (t.assigneeName ?? "").toLowerCase().includes(search);

  const shown = tickets.filter((t) => {
    if (!matchesSearch(t)) return false;
    if (filter === "mine") return t.assigneeId === user?.id;
    if (filter === "unassigned") return t.assigneeId === null;
    if (filter === "urgent") return t.priority === "urgent";
    return true;
  });

  const active = tickets.filter(isActive);
  const urgent = active.filter((t) => t.priority === "urgent").length;

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6 motion-safe:animate-rise">
        <div>
          <h1 className="font-display text-5xl leading-none font-bold tracking-tight sm:text-6xl">
            {isIt ? "All" : "Your"} tickets<span className="text-signal">.</span>
          </h1>
          <p className="mt-3 min-h-6 text-mist">
            {state.kind === "ready" && search && (
              <>
                {shown.length === 0 ? "No tickets match" : `${shown.length} ${shown.length === 1 ? "ticket matches" : "tickets match"}`}{" "}
                <span className="text-cream">“{params.get("q")?.trim()}”</span>
              </>
            )}
            {state.kind === "ready" && !search && (
              <>
                {active.length} open
                {urgent > 0 && (
                  <>
                    {" · "}
                    <span className="text-urgent">{urgent} urgent</span>
                  </>
                )}
                {isIt
                  ? ` · ${active.filter((t) => t.assigneeId === null).length} waiting for someone to pick them up`
                  : ` · ${tickets.length - active.length} resolved`}
              </>
            )}
          </p>
        </div>

        {isIt && (
          <div role="group" aria-label="Filter tickets" className="flex flex-wrap gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.02] p-1.5">
            {FILTERS.map(({ key, text }) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={`min-h-9 rounded-full px-4 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 ${
                  filter === key ? "bg-signal-strong font-semibold text-white" : "text-mist hover:text-cream"
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        )}
      </div>

      <MyDevices />

      <div className="mt-8 motion-safe:animate-rise [animation-delay:120ms]" aria-busy={state.kind === "loading"}>
        {state.kind === "loading" && <TicketBoardSkeleton />}

        {state.kind === "error" && (
          <div className="rounded-[20px] border border-white/10 bg-ink-800/60 p-8">
            <p className="font-display text-2xl font-semibold">Couldn't load the tickets.</p>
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

        {state.kind === "ready" && tickets.length === 0 && (
          <div className="rounded-[20px] border border-dashed border-white/10 p-10 text-center">
            <p className="font-display text-2xl font-semibold">No tickets yet.</p>
            <p className="mx-auto mt-2 max-w-md text-mist">
              {isIt
                ? "When someone reports a problem, it shows up here."
                : "Describe a problem in the bar below and it shows up here, with its status and who's working on it."}
            </p>
          </div>
        )}

        {state.kind === "ready" && tickets.length > 0 && (
          <TicketBoard
            tickets={shown}
            showRequester={isIt}
            highlightId={lastCreated?.id ?? null}
            actions={isIt && user ? { myId: user.id, onChanged: replaceTicket, onToast: showToast } : undefined}
          />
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
