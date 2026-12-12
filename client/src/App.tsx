import { Link, Outlet } from "react-router";
import { useAuth } from "./auth";
import ApiStatus from "./components/ApiStatus";
import { ReportBarProvider } from "./components/ReportBar";
import SearchBox from "./components/SearchBox";
import Sidebar from "./components/Sidebar";

// the frame around every page.
// logged in: the icon rail on the left, a thin status strip, the page, and the report bar.
// logged out (login / sign up): a simple header on top.
export default function App() {
  const { user } = useAuth();

  if (!user) {
    return (
      <div className="min-h-screen">
        <header className="border-b border-white/5">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-5">
            <Link to="/" className="group flex items-center gap-3">
              <span
                className="size-2.5 rotate-45 bg-signal shadow-[0_0_14px] shadow-signal transition group-hover:rotate-[135deg]"
                aria-hidden="true"
              />
              <span className="eyebrow text-sm whitespace-nowrap text-cream">TechSupport Hub</span>
            </Link>
            <div className="flex items-center gap-3">
              <div className="hidden sm:block">
                <ApiStatus />
              </div>
              <Link
                to="/login"
                className="eyebrow rounded-full bg-signal-strong px-4 py-2 text-[11px] text-white transition hover:bg-signal"
              >
                Log in
              </Link>
            </div>
          </div>
        </header>
        <Outlet />
      </div>
    );
  }

  return (
    <ReportBarProvider>
      <div className="min-h-screen md:flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 pt-6">
            <span className="eyebrow text-mist">
              TechSupport Hub · {user.role === "admin" ? "IT desk" : "Help desk"}
            </span>
            <div className="flex items-center gap-2.5">
              <SearchBox />
              <ApiStatus />
            </div>
          </div>
          <Outlet />
          {/* room at the bottom so the floating report bar never covers the end of a page */}
          <div aria-hidden="true" className="h-56" />
        </div>
      </div>
    </ReportBarProvider>
  );
}
