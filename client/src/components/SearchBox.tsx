import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

// the search in the top strip (inspired by tryjuice.ai's search icon that grows into a box).
// the words live in the address as /?q=..., so back, refresh and sharing the link all work.
// press "/" anywhere to start searching.
export default function SearchBox() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const query = pathname === "/" ? (params.get("q") ?? "") : "";
  const [open, setOpen] = useState(query !== "");
  const inputRef = useRef<HTMLInputElement>(null);

  // leaving the board (e.g. opening a ticket) closes the box
  useEffect(() => {
    if (pathname !== "/") setOpen(false);
  }, [pathname]);

  // coming back to a search (back button, refresh, a shared link) shows the box with it
  useEffect(() => {
    if (query) setOpen(true);
  }, [query]);

  // "/" opens the search from anywhere, unless you're already typing in a box
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // the board lives on the home page, so searching from anywhere else goes there
  function setQuery(value: string) {
    if (pathname !== "/") {
      navigate({ pathname: "/", search: value ? `?q=${encodeURIComponent(value)}` : "" });
    } else {
      setParams(value ? { q: value } : {}, { replace: true });
    }
  }

  function close() {
    if (query) setQuery("");
    setOpen(false);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      close();
      inputRef.current?.blur();
    }
    // "12" or "#12" + Enter jumps straight to that ticket
    const number = /^#?(\d+)$/.exec(query.trim());
    if (event.key === "Enter" && number) {
      setOpen(false);
      navigate(`/tickets/${number[1]}`);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        aria-label="Search tickets"
        className="flex min-h-10 items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-sm text-mist transition hover:border-white/25 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 sm:pr-2 sm:pl-3.5"
      >
        <SearchIcon />
        <span className="hidden sm:inline">Search tickets</span>
        <kbd aria-hidden="true" className="hidden h-6 min-w-6 place-items-center rounded-lg border border-white/15 font-sans text-xs text-cream sm:grid">
          /
        </kbd>
      </button>
    );
  }

  return (
    <div className="flex min-h-10 w-[min(20rem,60vw)] items-center gap-2.5 rounded-full border border-signal-soft/60 bg-signal/[0.08] pr-1.5 pl-3.5 shadow-[0_0_24px_-8px] shadow-signal motion-safe:animate-rise">
      <span className="text-signal-soft">
        <SearchIcon />
      </span>
      <label htmlFor="ticket-search" className="sr-only">
        Search tickets
      </label>
      <input
        id="ticket-search"
        ref={inputRef}
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        // close an empty search when you click away, but keep one that's filtering the board
        onBlur={() => !query && setOpen(false)}
        placeholder="Title, #number or name…"
        className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-mist/60 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <button
        type="button"
        onClick={close}
        aria-label="Clear and close search"
        className="grid size-7 shrink-0 place-items-center rounded-full text-mist transition hover:bg-white/10 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
