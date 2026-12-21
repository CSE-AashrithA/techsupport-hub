import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate } from "react-router";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { AssetIcon, ConditionBadge, kindPlural } from "../components/AssetBadges";
import { ASSET_CONDITIONS, ASSET_KINDS, label, type Asset, type AssetCondition, type AssetKind } from "../types";

// every company device in one place: what it is, what shape it's in, and who has it (IT only)

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; assets: Asset[] };

export default function AssetsPage() {
  const { user } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [kind, setKind] = useState<AssetKind | "all">("all");
  const [condition, setCondition] = useState<AssetCondition | "all">("all");
  const [find, setFind] = useState("");
  const [adding, setAdding] = useState(false);
  const [newId, setNewId] = useState<number | null>(null);

  const load = useCallback(() => {
    api
      .listAssets()
      .then((assets) => setState({ kind: "ready", assets }))
      .catch((err: Error) => setState({ kind: "error", message: err.message }));
  }, []);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [load, user?.role]);

  // the assets page is for the IT team only
  if (user?.role !== "admin") return <Navigate to="/" replace />;

  function handleAdded(asset: Asset) {
    setAdding(false);
    setNewId(asset.id);
    setKind("all");
    setCondition("all");
    setFind("");
    setState((current) => (current.kind === "ready" ? { kind: "ready", assets: [asset, ...current.assets] } : current));
  }

  const assets = state.kind === "ready" ? state.assets : [];
  const needle = find.trim().toLowerCase();
  const shown = assets.filter(
    (a) =>
      (kind === "all" || a.kind === kind) &&
      (condition === "all" || a.condition === condition) &&
      (!needle ||
        a.name.toLowerCase().includes(needle) ||
        (a.serialNumber ?? "").toLowerCase().includes(needle) ||
        (a.holderName ?? "").toLowerCase().includes(needle)),
  );

  const inUse = assets.filter((a) => a.condition !== "retired");
  const out = inUse.filter((a) => a.holderId !== null).length;
  const broken = inUse.filter((a) => a.condition === "broken").length;

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6 motion-safe:animate-rise">
        <div>
          <h1 className="font-display text-5xl leading-none font-bold tracking-tight sm:text-6xl">
            Assets<span className="text-signal">.</span>
          </h1>
          <p className="mt-3 min-h-6 text-mist">
            {state.kind === "ready" && (
              <>
                {inUse.length} {inUse.length === 1 ? "device" : "devices"} · {out} out · {inUse.length - out} in storage
                {broken > 0 && (
                  <>
                    {" · "}
                    <span className="text-urgent">{broken} broken</span>
                  </>
                )}
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdding((open) => !open)}
          aria-expanded={adding}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-signal-strong px-5 font-semibold text-white shadow-[0_0_30px_-6px] shadow-signal transition hover:bg-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60"
        >
          <span aria-hidden="true" className={`text-lg leading-none transition ${adding ? "rotate-45" : ""}`}>
            +
          </span>
          {adding ? "Close" : "Add a device"}
        </button>
      </div>

      {adding && <AddDeviceForm onAdded={handleAdded} onCancel={() => setAdding(false)} />}

      <div className="mt-8 flex flex-wrap items-center gap-3 motion-safe:animate-rise [animation-delay:80ms]">
        <div role="group" aria-label="Filter by kind" className="flex flex-wrap gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.02] p-1.5">
          {(["all", ...ASSET_KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`min-h-9 rounded-full px-3.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 ${
                kind === k ? "bg-signal-strong font-semibold text-white" : "text-mist hover:text-cream"
              }`}
            >
              {k === "all" ? "All" : kindPlural(k)}
            </button>
          ))}
        </div>

        <label className="relative inline-flex items-center">
          <span className="sr-only">Condition</span>
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as AssetCondition | "all")}
            className="min-h-11 cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[0.03] pr-9 pl-4 text-sm text-cream transition hover:border-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/50"
          >
            <option value="all" className="bg-ink-800">
              Any condition
            </option>
            {ASSET_CONDITIONS.map((c) => (
              <option key={c} value={c} className="bg-ink-800">
                {label(c)}
              </option>
            ))}
          </select>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute right-4 text-mist">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </label>

        <label className="flex min-h-11 flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.03] px-4 transition focus-within:border-signal-soft/60 sm:max-w-72">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="text-mist">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Find a device</span>
          <input
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder="Name, serial or person…"
            className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-mist/60 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-6 motion-safe:animate-rise [animation-delay:140ms]" aria-busy={state.kind === "loading"}>
        {state.kind === "loading" && (
          <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton h-40 rounded-[20px]" />
            ))}
          </div>
        )}

        {state.kind === "error" && (
          <div className="rounded-[20px] border border-white/10 bg-ink-800/60 p-8">
            <p className="font-display text-2xl font-semibold">Couldn't load the devices.</p>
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

        {state.kind === "ready" && assets.length === 0 && (
          <div className="rounded-[20px] border border-dashed border-white/10 p-10 text-center">
            <p className="font-display text-2xl font-semibold">No devices yet.</p>
            <p className="mx-auto mt-2 max-w-md text-mist">
              Add the company's laptops, monitors, phones and software licences, then hand them out to people.
            </p>
          </div>
        )}

        {state.kind === "ready" && assets.length > 0 && shown.length === 0 && (
          <p className="rounded-[20px] border border-dashed border-white/10 p-6 text-mist">No devices match those filters.</p>
        )}

        {shown.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((asset) => (
              <AssetCard key={asset.id} asset={asset} highlight={asset.id === newId} />
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

function AssetCard({ asset, highlight }: { asset: Asset; highlight: boolean }) {
  const retired = asset.condition === "retired";
  return (
    <li
      className={`relative rounded-[20px] border border-white/[0.08] bg-ink-800/70 p-5 transition duration-300 focus-within:border-signal-soft/50 hover:-translate-y-0.5 hover:border-signal-soft/45 ${
        retired ? "opacity-60" : ""
      } ${highlight ? "motion-safe:animate-flash" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`grid size-11 place-items-center rounded-2xl ${
            asset.condition === "broken" ? "bg-urgent/15 text-urgent" : "bg-signal/15 text-signal-soft"
          }`}
        >
          <AssetIcon kind={asset.kind} />
        </span>
        <ConditionBadge condition={asset.condition} />
      </div>
      <Link
        to={`/assets/${asset.id}`}
        className="mt-4 block text-[17px] leading-snug font-semibold text-cream after:absolute after:inset-0 after:rounded-[20px] focus-visible:outline-none"
      >
        {asset.name}
      </Link>
      <p className="mt-1 truncate font-mono text-xs text-mist">{asset.serialNumber ?? "No serial number"}</p>
      <p className="mt-4 flex items-center gap-2 border-t border-white/5 pt-3.5 text-sm">
        {asset.holderName ? (
          <>
            <span aria-hidden="true" className="size-2 rounded-full bg-emerald-400" />
            <span className="text-mist">With</span>
            <span className="truncate text-cream">{asset.holderName}</span>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="size-2 rounded-full bg-mist/50" />
            <span className="text-mist">{retired ? "Retired" : "In storage"}</span>
          </>
        )}
      </p>
    </li>
  );
}

const inputClass =
  "mt-2 block w-full rounded-xl border border-white/10 bg-ink-900/80 px-4 py-3 text-cream placeholder:text-mist/50 transition focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/30 aria-[invalid=true]:border-urgent";

const emptyForm = { name: "", kind: "laptop" as AssetKind, serialNumber: "", condition: "new" as AssetCondition, notes: "" };

function AddDeviceForm({ onAdded, onCancel }: { onAdded: (asset: Asset) => void; onCancel: () => void }) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => nameRef.current?.focus(), []);

  function update<K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors(({ [key]: _removed, ...rest }) => rest);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: 'Give the device a name, like "MacBook Pro 14"' });
      nameRef.current?.focus();
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      onAdded(await api.createAsset(form));
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) setErrors(err.fields);
      else setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      noValidate
      aria-label="Add a device"
      className="mt-6 rounded-[20px] border border-signal-soft/30 bg-ink-800/80 p-6 shadow-[0_30px_80px_-40px] shadow-signal motion-safe:animate-rise"
    >
      {formError && (
        <p role="alert" className="mb-5 rounded-xl border border-urgent/40 bg-urgent/10 px-4 py-3 text-sm">
          {formError}
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <Field id="asset-name" label="Name" error={errors.name}>
          <input
            id="asset-name"
            ref={nameRef}
            value={form.name}
            maxLength={120}
            onChange={(e) => update("name", e.target.value)}
            placeholder="MacBook Pro 14"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "asset-name-error" : undefined}
            className={inputClass}
          />
        </Field>
        <Field id="asset-serial" label="Serial number (optional)" error={errors.serialNumber}>
          <input
            id="asset-serial"
            value={form.serialNumber}
            maxLength={100}
            onChange={(e) => update("serialNumber", e.target.value)}
            placeholder="C02XL0AAJGH5"
            aria-invalid={Boolean(errors.serialNumber)}
            aria-describedby={errors.serialNumber ? "asset-serial-error" : undefined}
            className={`${inputClass} font-mono`}
          />
        </Field>
        <Field id="asset-kind" label="Kind" error={errors.kind}>
          <select id="asset-kind" value={form.kind} onChange={(e) => update("kind", e.target.value as AssetKind)} className={inputClass}>
            {ASSET_KINDS.map((k) => (
              <option key={k} value={k} className="bg-ink-800">
                {label(k)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="asset-condition" label="Condition" error={errors.condition}>
          <select
            id="asset-condition"
            value={form.condition}
            onChange={(e) => update("condition", e.target.value as AssetCondition)}
            className={inputClass}
          >
            {ASSET_CONDITIONS.filter((c) => c !== "retired").map((c) => (
              <option key={c} value={c} className="bg-ink-800">
                {label(c)}
              </option>
            ))}
          </select>
        </Field>
        <div className="md:col-span-2">
          <Field id="asset-notes" label="Notes (optional)" error={errors.notes}>
            <textarea
              id="asset-notes"
              rows={2}
              value={form.notes}
              maxLength={2000}
              onChange={(e) => update("notes", e.target.value)}
              placeholder="16 GB, US keyboard, bought March 2026"
              className={`${inputClass} resize-y`}
            />
          </Field>
        </div>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-white/10 px-5 py-3 text-sm text-mist transition hover:border-white/30 hover:text-cream"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-signal-strong px-6 py-3 text-sm font-semibold text-white shadow-[0_0_30px_-6px] shadow-signal transition hover:bg-signal disabled:opacity-60"
        >
          {saving ? "Adding…" : "Add device"}
        </button>
      </div>
    </form>
  );
}

function Field({ id, label: text, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="eyebrow text-mist">
        {text}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-urgent">
          {error}
        </p>
      )}
    </div>
  );
}
