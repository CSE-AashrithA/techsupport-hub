import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { api, ApiError } from "../api";
import { CATEGORIES, PRIORITIES, label, type Category, type MyAsset, type Priority, type Ticket } from "../types";

// the floating "describe what's wrong" bar docked at the bottom of every page
// (inspired by the prompt box on tryjuice.ai). it replaces the old report pop-up.

export interface Draft {
  category: Category;
  priority: Priority;
  text: string;
  // which of your devices it's about (null = none)
  assetId: number | null;
}

interface ReportBarValue {
  // the newest ticket sent from the bar, so a page can show it right away
  lastCreated: Ticket | null;
  // put something in the bar and move the cursor there (for "report a similar issue")
  fill: (draft: Partial<Draft>) => void;
  // just move the cursor to the bar
  focus: () => void;
}

const ReportBarContext = createContext<ReportBarValue | null>(null);

export function useReportBar() {
  const value = useContext(ReportBarContext);
  if (!value) throw new Error("useReportBar must be used inside <ReportBarProvider>");
  return value;
}

// example text in the box, so people know what kind of detail helps
const HINTS: Record<Category, string> = {
  hardware: "e.g. My laptop won't turn on after the update",
  software: "e.g. Excel crashes when I open the budget file",
  network: "e.g. Wi-Fi keeps dropping in Lab B",
  account: "e.g. I'm locked out of my email",
  other: "Describe what you need help with…",
};

const PRIORITY_DOT: Record<Priority, string> = {
  low: "bg-mist",
  medium: "bg-signal-soft",
  high: "bg-amber-400",
  urgent: "bg-urgent shadow-[0_0_8px] shadow-urgent",
};

// the api wants a title and a description, but the bar is one box.
// the first line becomes the title (cut at a word if it's long), and everything is the description.
export function splitReport(text: string) {
  const description = text.trim();
  let title = description.split("\n")[0].trim();
  if (title.length > 80) {
    const cut = title.slice(0, 80);
    const lastSpace = cut.lastIndexOf(" ");
    title = `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
  }
  return { title, description };
}

type Phase =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; ticket: Ticket }
  | { kind: "error"; message: string };

export function ReportBarProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>({ category: "hardware", priority: "medium", text: "", assetId: null });
  // your devices, for the "which device?" picker (empty = the picker stays hidden)
  const [devices, setDevices] = useState<MyAsset[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [lastCreated, setLastCreated] = useState<Ticket | null>(null);
  // goes up each time the bar is filled, which replays its little pulse
  const [nudges, setNudges] = useState(0);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const focus = useCallback(() => textRef.current?.focus(), []);

  useEffect(() => {
    let cancelled = false;
    api
      .myAssets()
      .then((list) => !cancelled && setDevices(list.filter((d) => d.condition !== "retired")))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const fill = useCallback(
    (next: Partial<Draft>) => {
      // only keep a device that's still yours (an old ticket's laptop may have been handed back)
      const assetId = next.assetId != null && devices.some((d) => d.id === next.assetId) ? next.assetId : null;
      setDraft((current) => ({ ...current, ...next, assetId }));
      setPhase({ kind: "idle" });
      setNudges((n) => n + 1);
      // wait a frame so the new text is in the box, then put the cursor at the end of it
      requestAnimationFrame(() => {
        const box = textRef.current;
        if (!box) return;
        box.focus();
        box.setSelectionRange(box.value.length, box.value.length);
      });
    },
    [devices],
  );

  // the "sent" message goes back to the normal hint after a few seconds
  useEffect(() => {
    if (phase.kind !== "sent") return;
    const timer = setTimeout(() => setPhase({ kind: "idle" }), 5000);
    return () => clearTimeout(timer);
  }, [phase]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (phase.kind === "sending") return;
    if (!draft.text.trim()) {
      setPhase({ kind: "error", message: "Describe the problem first" });
      textRef.current?.focus();
      return;
    }

    setPhase({ kind: "sending" });
    try {
      const ticket = await api.createTicket({
        ...splitReport(draft.text),
        category: draft.category,
        priority: draft.priority,
        assetId: draft.assetId,
      });
      setDraft((current) => ({ ...current, text: "", assetId: null }));
      setPhase({ kind: "sent", ticket });
      setLastCreated(ticket);
    } catch (err) {
      const fieldError = err instanceof ApiError ? Object.values(err.fields)[0] : undefined;
      setPhase({ kind: "error", message: fieldError ?? (err as Error).message });
    }
  }

  // cmd+enter (mac) or ctrl+enter sends, plain enter makes a new line
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) send();
  }

  const value = useMemo(() => ({ lastCreated, fill, focus }), [lastCreated, fill, focus]);
  const sending = phase.kind === "sending";

  return (
    <ReportBarContext.Provider value={value}>
      {children}

      <form
        onSubmit={send}
        noValidate
        aria-label="Report an issue"
        className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[min(760px,calc(100%-1rem))] rounded-[26px] border border-white/10 bg-ink-900/80 p-2.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85),0_0_60px_-24px_var(--color-signal)] backdrop-blur-xl sm:bottom-5 md:left-[72px]"
      >
        {/* replays a soft purple pulse around the bar whenever something fills it */}
        {nudges > 0 && (
          <span
            key={nudges}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[26px] motion-safe:animate-nudge"
          />
        )}

        <fieldset className="min-w-0">
          <legend className="sr-only">What kind of problem is it?</legend>
          <div className="flex gap-1 overflow-x-auto px-0.5 pb-2.5">
            {CATEGORIES.map((category) => (
              <label key={category} className="shrink-0 cursor-pointer">
                <input
                  type="radio"
                  name="report-category"
                  value={category}
                  checked={draft.category === category}
                  onChange={() => setDraft((current) => ({ ...current, category }))}
                  className="peer sr-only"
                />
                <span className="block rounded-xl border border-transparent px-3.5 py-1.5 text-sm text-mist transition hover:text-cream peer-checked:border-signal-soft/35 peer-checked:bg-signal/15 peer-checked:text-cream peer-focus-visible:ring-2 peer-focus-visible:ring-signal/50">
                  {label(category)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 pt-3 pb-2.5 transition focus-within:border-signal-soft/40">
          <label htmlFor="report-text" className="sr-only">
            Describe the problem
          </label>
          <textarea
            id="report-text"
            ref={textRef}
            rows={2}
            maxLength={5000}
            value={draft.text}
            onChange={(e) => {
              setDraft((current) => ({ ...current, text: e.target.value }));
              if (phase.kind === "error") setPhase({ kind: "idle" });
            }}
            onKeyDown={handleKeyDown}
            placeholder={HINTS[draft.category]}
            className="block w-full resize-none bg-transparent text-base leading-relaxed text-cream placeholder:text-mist/60 focus:outline-none"
          />
          <div className="mt-1.5 flex items-center justify-between gap-3">
            <span className="text-xs text-mist/60">⌘ + Enter to send</span>
            <button
              type="submit"
              disabled={sending}
              aria-label={sending ? "Sending to IT" : "Send to IT"}
              className={`grid size-10 shrink-0 place-items-center rounded-full bg-signal-strong text-white shadow-[0_0_24px_-6px] shadow-signal transition hover:bg-signal disabled:opacity-80 ${
                phase.kind === "sent" ? "motion-safe:animate-ripple" : ""
              }`}
            >
              {sending ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="motion-safe:animate-spin">
                  <path d="M12 3a9 9 0 1 0 9 9" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pt-2.5 pb-0.5 text-[13px]">
          <label className="relative inline-flex items-center">
            <span className="sr-only">Priority</span>
            <span aria-hidden="true" className={`pointer-events-none absolute left-1 size-2 rounded-full ${PRIORITY_DOT[draft.priority]}`} />
            <select
              value={draft.priority}
              onChange={(e) => setDraft((current) => ({ ...current, priority: e.target.value as Priority }))}
              className="min-h-8 cursor-pointer appearance-none rounded-lg bg-transparent pr-5 pl-5 text-cream hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/50"
            >
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority} className="bg-ink-800">
                  {label(priority)} priority
                </option>
              ))}
            </select>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute right-1 text-mist">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>

          {devices.length > 0 && (
            <label className="relative inline-flex min-w-0 items-center">
              <span className="sr-only">Which device is it about?</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute left-1 text-mist">
                <path d="M3 5h18v11H3zM8 20h8M12 16v4" />
              </svg>
              <select
                value={draft.assetId ?? ""}
                onChange={(e) => setDraft((current) => ({ ...current, assetId: e.target.value ? Number(e.target.value) : null }))}
                className={`min-h-8 max-w-52 cursor-pointer appearance-none truncate rounded-lg bg-transparent pr-5 pl-6 hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 ${
                  draft.assetId ? "text-cream" : "text-mist"
                }`}
              >
                <option value="" className="bg-ink-800">
                  No device
                </option>
                {devices.map((device) => (
                  <option key={device.id} value={device.id} className="bg-ink-800">
                    {device.name}
                  </option>
                ))}
              </select>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute right-1 text-mist">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </label>
          )}

          <span role="status" className="min-w-0">
            {phase.kind === "idle" && <span className="text-mist">Goes straight to the IT desk</span>}
            {phase.kind === "sending" && <span className="shine-text text-mist">Sending to IT…</span>}
            {phase.kind === "sent" && (
              <span className="text-emerald-300">
                Sent ·{" "}
                <Link to={`/tickets/${phase.ticket.id}`} className="underline decoration-emerald-300/40 underline-offset-2 hover:text-cream">
                  #{phase.ticket.id} is in the queue
                </Link>
              </span>
            )}
            {phase.kind === "error" && <span className="text-urgent">{phase.message}</span>}
          </span>
        </div>
      </form>
    </ReportBarContext.Provider>
  );
}
