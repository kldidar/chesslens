import { ChartLine, Clapperboard, LayoutGrid, LogOut, Settings, Upload } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import { useLogout, useMe } from "../../lib/queries";
import { buttonClass } from "../ui/buttonStyles";
import { Logo } from "./Logo";
import { ServiceStatus } from "./ServiceStatus";

const NAV = [
  { to: "/dashboard", key: "nav.games", icon: LayoutGrid },
  { to: "/import", key: "nav.import", icon: Upload },
  { to: "/insights", key: "nav.insights", icon: ChartLine },
  { to: "/videos", key: "nav.videos", icon: Clapperboard },
  { to: "/settings", key: "nav.settings", icon: Settings },
] as const;

export function AppShell() {
  const { t } = useI18n();
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent"
      >
        {t("nav.skip")}
      </a>
      <header className="sticky top-0 z-30 border-b border-hairline bg-canvas">
        <div className="mx-auto flex h-16 max-w-content items-center gap-2 px-4 sm:gap-6 sm:px-6 lg:px-8">
          <Logo to="/dashboard" collapse />
          <nav aria-label={t("nav.main")} className="flex h-full items-stretch gap-0.5 sm:gap-1">
            {NAV.map(({ to, key, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                // The text label shows from 768 px (UI-1, until Day 11 builds the SCREEN_MAP shell); below it the
                // accessible name and the tooltip carry it.
                aria-label={t(key)}
                title={t(key)}
                className={({ isActive }) =>
                  cn(
                    // The current page: primary ink and a 2 px accent rule on the header's edge (SCREEN_MAP §2).
                    "relative inline-flex items-center gap-2 px-2.5 text-label font-medium transition-colors sm:px-3",
                    "focus-visible:outline-offset-[-2px] after:absolute after:inset-x-2 after:bottom-0 after:h-0.5",
                    isActive ? "text-primary after:bg-accent-ink" : "text-secondary hover:text-primary",
                  )
                }
              >
                <Icon size={16} aria-hidden />
                <span className="hidden md:inline">{t(key)}</span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <span className="hidden max-w-56 truncate text-label text-muted xl:inline" title={me.data?.email}>
              {me.data?.display_name || me.data?.email}
            </span>
            <button
              type="button"
              onClick={() => logout.mutate(undefined, { onSettled: () => void navigate("/", { replace: true }) })}
              aria-label={t("nav.signOut")}
              title={t("nav.signOut")}
              className={buttonClass("quiet", "md")}
            >
              <LogOut size={16} aria-hidden />
              <span className="hidden lg:inline">{t("nav.signOut")}</span>
            </button>
          </div>
        </div>
      </header>
      <ServiceStatus />
      <main id="main" className="flex-1" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
