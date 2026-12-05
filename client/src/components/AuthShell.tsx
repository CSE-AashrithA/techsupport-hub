import type { ReactNode } from "react";

// shared layout for the login and sign up pages: big headline on the left, form card on the right
export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string;
  title: ReactNode;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-24 sm:pt-20 lg:grid-cols-[1fr_440px]">
      <div className="motion-safe:animate-rise">
        <p className="eyebrow text-signal">{eyebrow}</p>
        <h1 className="mt-5 font-display text-6xl leading-[0.9] font-bold tracking-tight uppercase sm:text-8xl">
          {title}
        </h1>
        <p className="mt-6 max-w-md text-lg text-mist">{subtitle}</p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-ink-800/70 p-6 shadow-[0_40px_120px_-30px] shadow-signal/40 backdrop-blur motion-safe:animate-rise [animation-delay:120ms] sm:p-8">
        {children}
        <p className="mt-6 border-t border-white/5 pt-5 text-center text-sm text-mist">{footer}</p>
      </div>
    </main>
  );
}

export const authInputClass =
  "mt-2 block w-full rounded-xl border border-white/10 bg-ink-900/80 px-4 py-3 text-cream placeholder:text-mist/50 transition focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/30 aria-[invalid=true]:border-urgent";

export function AuthField({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="eyebrow text-mist">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-urgent">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-mist/70">{hint}</p>
      )}
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="w-full rounded-full bg-signal-strong px-6 py-3 font-semibold text-white shadow-[0_0_30px_-6px] shadow-signal transition hover:bg-signal disabled:opacity-60"
    >
      {children}
    </button>
  );
}
