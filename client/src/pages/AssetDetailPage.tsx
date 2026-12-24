import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { AssetIcon, ConditionBadge } from "../components/AssetBadges";
import { PriorityLabel, StatusPill, timeAgo } from "../components/TicketBadges";
import {
  ASSET_CONDITIONS,
  label,
  type AssetCondition,
  type AssetWithHistory,
  type TeamMember,
} from "../types";

// one device: who has it, everyone who's had it, and its details (IT only)

type State =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; asset: AssetWithHistory };

const shortDate = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

// how long someone had a device: "2 days", "3 months"
function howLong(from: string, to: string | null) {
  const days = Math.floor(((to ? new Date(to) : new Date()).getTime() - new Date(from).getTime()) / 86_400_000);
  if (days < 1) return "less than a day";
  if (days < 60) return `${days} ${days === 1 ? "day" : "days"}`;
  const months = Math.round(days / 30);
  return `${months} months`;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function AssetDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    const assetId = Number(id);
    if (!Number.isSafeInteger(assetId) || assetId <= 0) {
      setState({ kind: "not-found" });
      return;
    }
    setState({ kind: "loading" });
    api
      .getAsset(assetId)
      .then((asset) => setState({ kind: "ready", asset }))
      .catch((err: Error) =>
        setState(err instanceof ApiError && err.status === 404 ? { kind: "not-found" } : { kind: "error", message: err.message }),
      );
  }, [id]);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [load, user?.role]);

  // device pages are for the IT team only
  if (user?.role !== "admin") return <Navigate to="/" replace />;

  const replace = (asset: AssetWithHistory) => setState({ kind: "ready", asset });

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <Link to="/assets" className="eyebrow inline-flex min-h-10 items-center gap-2 text-mist transition hover:text-signal">
        <span aria-hidden="true">←</span> All devices
      </Link>

      {state.kind === "loading" && (
        <div aria-hidden="true" className="mt-6 space-y-4">
          <div className="skeleton h-4 w-40 rounded" />
          <div className="skeleton h-14 w-2/3 rounded-xl" />
          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <div className="skeleton h-72 rounded-[20px]" />
            <div className="skeleton h-72 rounded-[20px]" />
          </div>
        </div>
      )}

      {state.kind === "not-found" && (
        <div className="mt-10">
          <h1 className="font-display text-5xl leading-[0.9] font-bold tracking-tight uppercase sm:text-7xl">
            Device not found<span className="text-signal">.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-mist">There's no device #{id}. The link may have a typo.</p>
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-10">
          <p className="font-display text-3xl font-semibold">Couldn't load this device.</p>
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

      {state.kind === "ready" && <AssetView asset={state.asset} onChanged={replace} />}
    </main>
  );
}

function AssetView({ asset, onChanged }: { asset: AssetWithHistory; onChanged: (asset: AssetWithHistory) => void }) {
  return (
    <>
      <header className="mt-6 flex flex-wrap items-center gap-5 motion-safe:animate-rise">
        <span
          className={`grid size-16 place-items-center rounded-[22px] ${
            asset.condition === "broken" ? "bg-urgent/15 text-urgent" : "bg-signal/15 text-signal-soft"
          }`}
        >
          <AssetIcon kind={asset.kind} className="size-8" />
        </span>
        <div className="min-w-0">
          <p className="eyebrow text-mist">
            #{asset.id} · {label(asset.kind)}
          </p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-bold tracking-tight sm:text-5xl">{asset.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <ConditionBadge condition={asset.condition} />
            <span className="font-mono text-sm text-mist">{asset.serialNumber ?? "No serial number"}</span>
          </div>
        </div>
      </header>

      <div className="mt-10 grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5 motion-safe:animate-rise [animation-delay:90ms]">
          <HolderPanel asset={asset} onChanged={onChanged} />
          <HistoryPanel asset={asset} />
          <TicketsPanel asset={asset} />
        </div>
        <div className="motion-safe:animate-rise [animation-delay:180ms]">
          <DetailsPanel asset={asset} onChanged={onChanged} />
        </div>
      </div>
    </>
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

const primaryButton =
  "min-h-10 rounded-full bg-signal-strong px-5 text-sm font-semibold text-white shadow-[0_0_24px_-6px] shadow-signal transition hover:bg-signal disabled:opacity-60";
const ghostButton =
  "min-h-10 rounded-full border border-white/15 px-5 text-sm text-cream transition hover:border-signal-soft hover:bg-signal/10 disabled:opacity-60";

// who has the device now, and the buttons to hand it out or take it back
function HolderPanel({ asset, onChanged }: { asset: AssetWithHistory; onChanged: (asset: AssetWithHistory) => void }) {
  const [picking, setPicking] = useState(false);
  const [people, setPeople] = useState<TeamMember[] | null>(null);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = asset.history.find((h) => h.returnedAt === null);
  const retired = asset.condition === "retired";

  // load everyone with an account the first time the picker opens
  useEffect(() => {
    if (!picking || people) return;
    api
      .listUsers()
      .then((list) => setPeople([...list].sort((a, b) => a.name.localeCompare(b.name))))
      .catch((err: Error) => setError(err.message));
  }, [picking, people]);

  async function run(work: () => Promise<AssetWithHistory>) {
    setBusy(true);
    setError(null);
    try {
      onChanged(await work());
      setPicking(false);
      setChosen("");
    } catch (err) {
      setError(err instanceof ApiError ? (Object.values(err.fields)[0] ?? err.message) : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handOut(event: FormEvent) {
    event.preventDefault();
    if (!chosen) {
      setError("Pick who gets it");
      return;
    }
    run(() => api.assignAsset(asset.id, Number(chosen)));
  }

  return (
    <Panel title="Who has it">
      {asset.holderName && current ? (
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-signal-strong text-sm font-semibold text-white">
            {initials(asset.holderName)}
          </span>
          <div>
            <p className="text-lg font-semibold text-cream">{asset.holderName}</p>
            <p className="text-sm text-mist">
              since {shortDate(current.assignedAt)} · {howLong(current.assignedAt, null)}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full border border-dashed border-white/20 text-mist">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8l9-5 9 5v8l-9 5-9-5z" />
              <path d="M3 8l9 5 9-5M12 13v8" />
            </svg>
          </span>
          <div>
            <p className="text-lg font-semibold text-cream">{retired ? "Retired" : "In storage"}</p>
            <p className="text-sm text-mist">
              {retired ? "Set its condition back to good or fair to hand it out again." : "Nobody has it right now."}
            </p>
          </div>
        </div>
      )}

      {!retired && !picking && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => setPicking(true)} disabled={busy} className={primaryButton}>
            {asset.holderId ? "Hand to someone else" : "Hand out"}
          </button>
          {asset.holderId && (
            <button type="button" onClick={() => run(() => api.returnAsset(asset.id))} disabled={busy} className={ghostButton}>
              {busy ? "Saving…" : "Take back"}
            </button>
          )}
        </div>
      )}

      {picking && (
        <form onSubmit={handOut} onKeyDown={(e) => e.key === "Escape" && setPicking(false)} className="mt-5 flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Who gets it</span>
            <select
              autoFocus
              value={chosen}
              onChange={(e) => {
                setChosen(e.target.value);
                setError(null);
              }}
              disabled={people === null}
              className="min-h-10 w-full cursor-pointer appearance-none rounded-full border border-white/15 bg-ink-900/70 pr-9 pl-4 text-sm text-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/50"
            >
              <option value="" className="bg-ink-800">
                {people === null ? "Loading people…" : "Pick a person"}
              </option>
              {(people ?? [])
                .filter((p) => p.id !== asset.holderId)
                .map((p) => (
                  <option key={p.id} value={p.id} className="bg-ink-800">
                    {p.name} ({p.email})
                  </option>
                ))}
            </select>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-mist">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? "Saving…" : "Hand over"}
          </button>
          <button type="button" onClick={() => setPicking(false)} className={ghostButton}>
            Cancel
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-urgent">
          {error}
        </p>
      )}
    </Panel>
  );
}

// everyone who has had the device, newest first, as a timeline
function HistoryPanel({ asset }: { asset: AssetWithHistory }) {
  return (
    <Panel title={`History · ${asset.history.length}`}>
      {asset.history.length === 0 ? (
        <p className="text-mist">Nobody has had this device yet. Added {timeAgo(asset.createdAt)}.</p>
      ) : (
        <ol className="relative space-y-5 border-l border-white/10 pl-6">
          {asset.history.map((h) => {
            const now = h.returnedAt === null;
            return (
              <li key={h.id} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 -left-[29.5px] size-3 rounded-full border-2 ${
                    now ? "border-signal bg-signal shadow-[0_0_12px] shadow-signal" : "border-white/25 bg-ink-900"
                  }`}
                />
                <p className="font-medium text-cream">
                  {h.userName}
                  {now && <span className="eyebrow ml-2 rounded-full bg-signal/15 px-2 py-0.5 text-[9px] text-signal-soft">Has it now</span>}
                </p>
                <p className="mt-0.5 text-sm text-mist">
                  {shortDate(h.assignedAt)} – {now ? "now" : shortDate(h.returnedAt!)} · {howLong(h.assignedAt, h.returnedAt)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

// every ticket reported about this device, newest first
function TicketsPanel({ asset }: { asset: AssetWithHistory }) {
  const { tickets } = asset;
  return (
    <Panel title={`Tickets about this device · ${tickets.length}`}>
      {tickets.length === 0 ? (
        <p className="text-mist">No problems reported with this device.</p>
      ) : (
        <>
          {/* a device that keeps breaking is worth a second look */}
          {tickets.length >= 3 && asset.condition !== "retired" && (
            <p className="mb-4 rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-cream">
              This device has had {tickets.length} tickets. It might be time to replace it.
            </p>
          )}
          <ul className="divide-y divide-white/5">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link
                  to={`/tickets/${t.id}`}
                  className="group -mx-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl px-3 py-3 transition hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50"
                >
                  <span className="w-12 shrink-0 text-sm text-mist tabular-nums">#{t.id}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-cream transition group-hover:text-signal-soft">{t.title}</span>
                    <span className="block text-xs text-mist">
                      {t.requesterName} · {timeAgo(t.createdAt)}
                    </span>
                  </span>
                  <PriorityLabel priority={t.priority} />
                  <StatusPill status={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

const inputClass =
  "mt-2 block w-full rounded-xl border border-white/10 bg-ink-900/80 px-4 py-2.5 text-cream placeholder:text-mist/50 transition focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/30 aria-[invalid=true]:border-urgent";

// the device's details, editable, plus retiring it
function DetailsPanel({ asset, onChanged }: { asset: AssetWithHistory; onChanged: (asset: AssetWithHistory) => void }) {
  const [form, setForm] = useState({
    name: asset.name,
    serialNumber: asset.serialNumber ?? "",
    condition: asset.condition,
    notes: asset.notes,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmRetire, setConfirmRetire] = useState(false);

  // when the device changes (e.g. after a save), start from its new values
  useEffect(() => {
    setForm({ name: asset.name, serialNumber: asset.serialNumber ?? "", condition: asset.condition, notes: asset.notes });
  }, [asset]);

  const changes: Record<string, string> = {};
  if (form.name.trim() !== asset.name) changes.name = form.name;
  if (form.serialNumber.trim() !== (asset.serialNumber ?? "")) changes.serialNumber = form.serialNumber;
  if (form.condition !== asset.condition) changes.condition = form.condition;
  if (form.notes.trim() !== asset.notes) changes.notes = form.notes;
  const dirty = Object.keys(changes).length > 0;

  async function save(update: Record<string, string>, done: string) {
    setSaving(true);
    setErrors({});
    setNote(null);
    try {
      onChanged(await api.updateAsset(asset.id, update));
      setNote(done);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) setErrors(err.fields);
      else setNote((err as Error).message);
    } finally {
      setSaving(false);
      setConfirmRetire(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: "Give the device a name" });
      return;
    }
    if (dirty) save(changes, "Saved");
  }

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors(({ [key]: _removed, ...rest }) => rest);
    setNote(null);
  }

  return (
    <Panel title="Details">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field id="edit-name" label="Name" error={errors.name}>
          <input id="edit-name" value={form.name} maxLength={120} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} className={inputClass} />
        </Field>
        <Field id="edit-serial" label="Serial number" error={errors.serialNumber}>
          <input
            id="edit-serial"
            value={form.serialNumber}
            maxLength={100}
            onChange={(e) => set("serialNumber", e.target.value)}
            placeholder="None"
            aria-invalid={Boolean(errors.serialNumber)}
            className={`${inputClass} font-mono`}
          />
        </Field>
        <Field id="edit-condition" label="Condition" error={errors.condition}>
          <select id="edit-condition" value={form.condition} onChange={(e) => set("condition", e.target.value as AssetCondition)} className={inputClass}>
            {ASSET_CONDITIONS.map((c) => (
              <option key={c} value={c} className="bg-ink-800">
                {label(c)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="edit-notes" label="Notes" error={errors.notes}>
          <textarea id="edit-notes" rows={3} value={form.notes} maxLength={2000} onChange={(e) => set("notes", e.target.value)} className={`${inputClass} resize-y`} />
        </Field>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span role="status" className="text-sm text-emerald-300">
            {note}
          </span>
          <button type="submit" disabled={!dirty || saving} className={`${primaryButton} disabled:shadow-none`}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>

      {asset.condition !== "retired" && (
        <div className="mt-6 border-t border-white/5 pt-5">
          {confirmRetire ? (
            <div role="alert" className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm">
              <p className="text-cream">
                Retiring moves it to the bottom of the list{asset.holderName ? ` and takes it back from ${asset.holderName}` : ""}. You can
                bring it back later by changing its condition.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setConfirmRetire(false)} className={ghostButton}>
                  Cancel
                </button>
                <button type="button" onClick={() => save({ condition: "retired" }, "Retired")} disabled={saving} className={primaryButton}>
                  Retire it
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmRetire(true)} className="text-sm text-mist underline-offset-4 transition hover:text-urgent hover:underline">
              Retire this device…
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

function Field({ id, label: text, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="eyebrow text-mist">
        {text}
      </label>
      {children}
      {error && <p className="mt-1.5 text-sm text-urgent">{error}</p>}
    </div>
  );
}
