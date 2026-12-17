import type { ReactNode, SVGProps } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "../auth";

// the slim icon rail on the left (a bar across the top on phones).
// inspired by tryjuice.ai: icons only, the account pinned to the bottom.

const iconProps: SVGProps<SVGSVGElement> = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

const TicketIcon = () => (
  <svg {...iconProps}>
    <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
    <path d="M14 5v12" strokeDasharray="2 2" />
  </svg>
);

const ChartIcon = () => (
  <svg {...iconProps}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);

const MonitorIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </svg>
);

const PeopleIcon = () => (
  <svg {...iconProps}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 20c.8-3.4 3-5 6-5s5.2 1.6 6 5M16 4.5a3 3 0 0 1 0 6M18 15c1.6.6 2.6 2.2 3 5" />
  </svg>
);

const LogoutIcon = () => (
  <svg {...iconProps}>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" />
  </svg>
);

// the name that slides out next to an icon on hover (desktop only)
function Tip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-full ml-3 hidden -translate-x-1 rounded-lg border border-white/10 bg-ink-800 px-2.5 py-1 text-xs whitespace-nowrap text-cream opacity-0 shadow-lg transition group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 md:block"
    >
      {children}
    </span>
  );
}

const itemClass = "group relative grid size-11 shrink-0 place-items-center rounded-2xl transition";

function RailLink({ to, label, active, children }: { to: string; label: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`${itemClass} ${active ? "bg-signal/15 text-signal-soft" : "text-mist hover:bg-white/5 hover:text-cream"}`}
    >
      {children}
      <Tip>{label}</Tip>
    </Link>
  );
}

// a page that's on the roadmap but not built yet: shown dimmed, not clickable
function ComingSoon({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className={`${itemClass} cursor-default text-mist/35`}>
      {children}
      <span className="sr-only">{label} (coming soon)</span>
      <Tip>{label} · coming soon</Tip>
    </span>
  );
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  if (!user) return null;

  const isIt = user.role === "admin";
  const onTickets = pathname === "/" || pathname.startsWith("/tickets");
  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-30 flex items-center gap-2 border-b border-white/5 bg-ink-950/80 px-4 py-3 backdrop-blur md:h-screen md:w-[72px] md:shrink-0 md:flex-col md:border-r md:border-b-0 md:px-0 md:py-6"
    >
      <Link to="/" aria-label="TechSupport Hub home" className="group mr-2 grid size-11 place-items-center md:mr-0 md:mb-5">
        <span
          aria-hidden="true"
          className="size-3 rotate-45 rounded-[2px] bg-signal shadow-[0_0_18px] shadow-signal transition duration-500 group-hover:rotate-[135deg]"
        />
      </Link>

      <RailLink to="/" label={isIt ? "All tickets" : "My tickets"} active={onTickets}>
        <TicketIcon />
      </RailLink>
      {isIt && (
        <>
          <RailLink to="/dashboard" label="Dashboard" active={pathname.startsWith("/dashboard")}>
            <ChartIcon />
          </RailLink>
          <RailLink to="/team" label="Team" active={pathname.startsWith("/team")}>
            <PeopleIcon />
          </RailLink>
          <ComingSoon label="Assets">
            <MonitorIcon />
          </ComingSoon>
        </>
      )}

      <div className="flex-1" />

      <span
        title={user.name}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-signal-strong text-xs font-semibold text-white"
      >
        <span aria-hidden="true">{initials}</span>
        <span className="sr-only">Logged in as {user.name}</span>
      </span>
      <button type="button" onClick={logout} aria-label="Log out" className={`${itemClass} text-mist hover:bg-white/5 hover:text-cream md:mt-2`}>
        <LogoutIcon />
        <Tip>Log out</Tip>
      </button>
    </nav>
  );
}
