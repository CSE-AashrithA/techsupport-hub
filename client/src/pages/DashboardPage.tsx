import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { label, type Stats } from "../types";

// the IT team's overview: what's waiting, how fast things get fixed, and who's busy.
// numbers come from GET /api/stats and refresh every minute.

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; stats: Stats; at: Date };

const REFRESH_MS = 60_000;

export default function DashboardPage() {
  const { user } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    api
      .getStats()
      .then((stats) => setState({ kind: "ready", stats, at: new Date() }))
      // keep showing the last numbers if a refresh fails, only show the error if we have nothing
      .catch((err: Error) => setState((current) => (current.kind === "ready" ? current : { kind: "error", message: err.message })));
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") return;
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, user?.role]);

  // the dashboard is for the IT team only
  if (user?.role !== "admin") return <Navigate to="/" replace />;

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4 motion-safe:animate-rise">
        <div>
          <h1 className="font-display text-5xl leading-none font-bold tracking-tight sm:text-6xl">
            Dashboard<span className="text-signal">.</span>
          </h1>
          <p className="mt-3 min-h-6 text-mist">
            {state.kind === "ready"
              ? `Live from the help desk · updated ${state.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : "Live from the help desk"}
          </p>
        </div>
        <span className="eyebrow flex items-center gap-2 text-emerald-300">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
          </span>
          Live
        </span>
      </div>

      {state.kind === "loading" && (
        <div aria-hidden="true" className="mt-8 space-y-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-28 rounded-[20px]" />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="skeleton h-72 rounded-[20px]" />
            <div className="skeleton h-72 rounded-[20px]" />
          </div>
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-8 rounded-[20px] border border-white/10 bg-ink-800/60 p-8">
          <p className="font-display text-2xl font-semibold">Couldn't load the numbers.</p>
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

      {state.kind === "ready" && <DashboardView stats={state.stats} />}
    </main>
  );
}

function DashboardView({ stats }: { stats: Stats }) {
  return (
    <div className="mt-8 space-y-5">
      <div className="grid grid-cols-2 gap-4 motion-safe:animate-rise sm:grid-cols-3 lg:grid-cols-5">
        <StatTile title="Open" value={stats.open} />
        <StatTile title="In progress" value={stats.inProgress} />
        <StatTile title="Urgent" value={stats.urgent} tone={stats.urgent > 0 ? "text-urgent" : undefined} />
        <StatTile title="Unassigned" value={stats.unassigned} tone={stats.unassigned > 0 ? "text-signal-soft" : undefined} />
        <StatTile title="Avg time to fix" value={stats.avgFixHours} decimals={1} suffix="h" note="last 30 days" />
      </div>

      <div className="grid gap-5 motion-safe:animate-rise [animation-delay:100ms] lg:grid-cols-[1.4fr_1fr]">
        <ResolvedChart days={stats.resolvedPerDay} />
        <Panel title="Waiting, by category">
          {stats.byCategory.length === 0 ? (
            <p className="text-mist">Nothing waiting. Nice.</p>
          ) : (
            <Bars rows={stats.byCategory.map((c) => ({ key: c.category, name: label(c.category), value: c.count }))} />
          )}
        </Panel>
      </div>

      <div className="motion-safe:animate-rise [animation-delay:200ms]">
        <Panel title="IT team workload">
          <Bars
            rows={stats.workload.map((p) => ({ key: String(p.id), name: p.name, value: p.active, avatar: true }))}
            emptyText="Free"
          />
          <p className="mt-4 text-xs text-mist/70">Unfinished tickets assigned to each person.</p>
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-[20px] border border-white/[0.08] bg-ink-800/70 p-6">
      <h2 className="eyebrow text-mist">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// counts up to the target, starting from wherever it was (so a refresh doesn't restart at 0)
function useCountUp(target: number, duration = 1000) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  const from = useRef(value);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const startValue = from.current;
    let frame = 0;

    function tick(now: number) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startValue + (target - startValue) * eased;
      from.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

function StatTile({
  title,
  value,
  decimals = 0,
  suffix = "",
  tone,
  note,
}: {
  title: string;
  value: number | null;
  decimals?: number;
  suffix?: string;
  tone?: string;
  note?: string;
}) {
  const shown = useCountUp(value ?? 0);
  return (
    <div className="rounded-[20px] border border-white/[0.08] bg-ink-800/70 p-5">
      <p className={`font-display text-4xl font-semibold tabular-nums ${tone ?? "text-cream"}`}>
        {value === null ? "–" : `${shown.toFixed(decimals)}${suffix}`}
      </p>
      <p className="eyebrow mt-2 text-[10px] text-mist">{title}</p>
      {note && <p className="mt-1 text-[11px] text-mist/60">{value === null ? "nothing fixed yet" : note}</p>}
    </div>
  );
}

// keeps track of an element's width so the chart is drawn at its real size
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

const CHART_HEIGHT = 160;

// "2026-12-14" -> "Mon"
function weekday(day: string) {
  return new Date(`${day}T00:00`).toLocaleDateString([], { weekday: "short" });
}

function ResolvedChart({ days }: { days: Stats["resolvedPerDay"] }) {
  const [chartRef, width] = useWidth<HTMLDivElement>(500);
  const total = days.reduce((sum, d) => sum + d.count, 0);
  // at least 1 so a week with nothing resolved draws a flat line instead of dividing by 0
  const max = Math.max(1, ...days.map((d) => d.count));
  const pad = 8;
  const step = width / Math.max(1, days.length - 1);
  const points = days.map((d, i) => [i * step, CHART_HEIGHT - pad - (d.count / max) * (CHART_HEIGHT - pad * 2)] as const);
  const line = points.map(([x, y]) => `${x},${y}`).join(" ");
  const area = `0,${CHART_HEIGHT} ${line} ${width},${CHART_HEIGHT}`;
  const [lastX, lastY] = points[points.length - 1] ?? [0, CHART_HEIGHT];
  const summary = days.map((d) => `${weekday(d.day)} ${d.count}`).join(", ");

  return (
    <Panel title="Resolved · last 7 days">
      <p className="-mt-2 mb-4 font-display text-3xl font-semibold">
        {total} <span className="text-base font-normal text-mist">{total === 1 ? "ticket" : "tickets"} fixed</span>
      </p>
      <div ref={chartRef}>
        <svg
          viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
          height={CHART_HEIGHT}
          className="block w-full overflow-visible"
          role="img"
          aria-label={`Tickets resolved per day: ${summary}`}
        >
          <defs>
            <linearGradient id="resolved-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-signal)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--color-signal)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={area} fill="url(#resolved-fill)" className="motion-safe:animate-rise [animation-delay:1.2s]" />
          <polyline
            points={line}
            pathLength={1}
            fill="none"
            stroke="var(--color-signal)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="motion-safe:animate-draw motion-safe:[stroke-dasharray:1]"
          />
          <circle cx={lastX} cy={lastY} r="4.5" fill="var(--color-signal)" className="motion-safe:animate-rise [animation-delay:1.9s]" />
        </svg>
      </div>
      <div aria-hidden="true" className="mt-3 flex justify-between text-[11px] text-mist/70">
        {days.map((d, i) => (
          <span key={d.day} className={i === days.length - 1 ? "text-cream" : undefined}>
            {i === days.length - 1 ? "Today" : weekday(d.day)}
            <span className="block text-center tabular-nums text-mist">{d.count}</span>
          </span>
        ))}
      </div>
    </Panel>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// horizontal bars, longest = the biggest number
function Bars({
  rows,
  emptyText,
}: {
  rows: { key: string; name: string; value: number; avatar?: boolean }[];
  emptyText?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-3">
          {row.avatar && (
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-signal/25 text-[11px] font-semibold text-signal-soft">
              {initials(row.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-cream">{row.name}</span>
              <span className="shrink-0 text-mist tabular-nums">{row.value === 0 && emptyText ? emptyText : row.value}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full origin-left rounded-full bg-gradient-to-r from-signal-strong to-signal-soft transition-[width] duration-700"
                style={{ width: `${(row.value / max) * 100}%` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
