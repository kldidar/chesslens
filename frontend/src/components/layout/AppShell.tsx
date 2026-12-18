import { ChartLine, Clapperboard, LayoutGrid, LogOut, Settings, Upload } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { cn } from "../../lib/format";
import { useLogout, useMe } from "../../lib/queries";
import { Logo } from "./Logo";

const NAV = [
  { to: "/dashboard", label: "Games", icon: LayoutGrid },
  { to: "/import", label: "Import", icon: Upload },
  { to: "/insights", label: "Insights", icon: ChartLine },
  { to: "/videos", label: "Videos", icon: Clapperboard },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppShell() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-lens-400 focus:px-3 focus:py-2 focus:text-ink-950"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-900/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-3 sm:gap-6 sm:px-6">
          <Logo to="/dashboard" />
          <nav aria-label="Main" className="flex items-center gap-0.5 sm:gap-1">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                // The text label is hidden on small screens; keep an accessible name and a tooltip.
                aria-label={label}
                title={label}
                className={({ isActive }) =>
                  cn(
                    "inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors sm:px-3",
                    isActive ? "bg-white/[0.07] text-fog-100" : "text-fog-400 hover:text-fog-100",
                  )
                }
              >
                <Icon size={16} aria-hidden />
                <span className="hidden sm:inline">{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <span className="hidden max-w-[220px] truncate text-sm text-fog-400 md:inline" title={me.data?.email}>
              {me.data?.display_name || me.data?.email}
            </span>
            <button
              type="button"
              onClick={() => logout.mutate(undefined, { onSettled: () => void navigate("/", { replace: true }) })}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm sm:px-3 text-fog-400 transition-colors hover:bg-white/[0.06] hover:text-fog-100"
            >
              <LogOut size={16} aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
