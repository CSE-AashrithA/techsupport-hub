import { Link, Outlet } from "react-router";
import { useAuth } from "./auth";
import ApiStatus from "./components/ApiStatus";

// the frame around every page: header on top, the current page below
export default function App() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/5">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Link to="/" className="group flex items-center gap-3">
            <span
              className="size-2.5 rotate-45 bg-signal shadow-[0_0_14px] shadow-signal transition group-hover:rotate-[135deg]"
              aria-hidden="true"
            />
            <span className="eyebrow text-sm whitespace-nowrap text-cream">TechSupport Hub</span>
          </Link>
          <div className="flex items-center gap-3">
            {/* on phones the header only has room for the account controls */}
            <div className="hidden sm:block">
              <ApiStatus />
            </div>
            {user ? (
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-9 place-items-center rounded-full bg-signal-strong text-xs font-semibold text-white"
                >
                  {user.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <span className="hidden text-sm text-cream md:inline">{user.name}</span>
                <button
                  type="button"
                  onClick={logout}
                  className="eyebrow rounded-full border border-white/15 px-3 py-2 text-[10px] text-mist transition hover:border-signal hover:text-cream"
                >
                  Log out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="eyebrow rounded-full bg-signal-strong px-4 py-2 text-[11px] text-white transition hover:bg-signal"
              >
                Log in
              </Link>
            )}
          </div>
        </div>
      </header>

      <Outlet />
    </div>
  );
}
