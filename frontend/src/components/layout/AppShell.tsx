import { ArrowLeft, CircleUser, Ellipsis, LogOut, Settings } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { useI18n } from "../../i18n/context";
import { LOCALES } from "../../i18n/locales";
import { APPEARANCES, useAppearance } from "../../lib/appearance";
import { cn } from "../../lib/format";
import { useLogout, useMe } from "../../lib/queries";
import { notify } from "../../state/notifications";
import { iconButtonClass } from "../ui/buttonStyles";
import { Container } from "../ui/Layout";
import { Menu, type MenuItem } from "../ui/Menu";
import { Toaster } from "../ui/Toaster";
import { APPEARANCE_ICONS } from "../ui/AppearanceSwitch";
import { useChooseLanguage } from "./language";
import { LanguageSwitch } from "./LanguageSwitch";
import { Logo } from "./Logo";
import { RequireAuth } from "./RequireAuth";
import { ServiceStatus } from "./ServiceStatus";
import { SECTIONS, sectionOf, StudioBarContext, type StudioBarConfig } from "./shell";

/**
 * The signed-in shell (SCREEN_MAP §2, ADR-0011, ADR-0017).
 *
 * * From 768 px: a 56 px top bar with the mark, the four sections, the language switch and the account menu.
 * * Below 768 px: the top bar keeps the mark, the language switch and the account menu; the sections move to a
 *   64 px tab bar at the bottom edge, in thumb reach.
 * * Below 640 px on a studio screen: a 48 px studio bar replaces the top bar and the tab bar is hidden, so the
 *   board and the replay controls get the height.
 *
 * Every bar is in the page from the start and CSS picks which one shows, so nothing jumps when the width changes
 * or when the account loads. Pages render inside `RequireAuth`, so the frame is drawn before the session check
 * ends.
 */

/** The first tab stop on every page: jumps over the bars to the content. */
export function SkipLink() {
  const { t } = useI18n();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent"
    >
      {t("nav.skip")}
    </a>
  );
}

/** Settings, Appearance and Sign out, under the account's name and email. */
function AccountMenu() {
  const { t } = useI18n();
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const { appearance, setAppearance } = useAppearance();
  const user = me.data;
  if (!user) {
    // The session check is still running: hold the button's place so the bar does not move.
    return <span aria-hidden className="size-9 rounded-full bg-raised" />;
  }
  const items: MenuItem[] = [
    { id: "settings", label: t("nav.settings"), icon: <Settings />, onSelect: () => void navigate("/settings") },
    ...APPEARANCES.map((value) => {
      const Icon = APPEARANCE_ICONS[value];
      return {
        id: `appearance-${value}`,
        group: t("appearance.label"),
        label: t(`appearance.${value}`),
        icon: <Icon />,
        checked: appearance === value,
        onSelect: () => setAppearance(value),
      };
    }),
    {
      id: "sign-out",
      label: t("nav.signOut"),
      icon: <LogOut />,
      onSelect: () =>
        logout.mutate(undefined, {
          onError: () => notify("error", t("nav.signOutFailed")),
          onSettled: () => void navigate("/", { replace: true }),
        }),
    },
  ];
  return (
    <Menu
      label={t("nav.account")}
      iconOnly
      icon={<CircleUser size={20} aria-hidden />}
      variant="quiet"
      header={
        <div className="max-w-64">
          {user.display_name && <p className="truncate text-label font-semibold text-primary">{user.display_name}</p>}
          <p className="truncate text-caption text-muted">{user.email}</p>
        </div>
      }
      items={items}
    />
  );
}

/** The sections as a row of text links in the top bar (from 768 px). */
function TopNav({ current }: { current: string | null }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.main")} className="hidden h-full items-stretch md:flex">
      {SECTIONS.map(({ to, key }) => {
        const active = current === to;
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? "page" : undefined}
            className={cn(
              // The current section: primary ink and a 2 px accent rule on the bar's bottom edge (SCREEN_MAP §2).
              "relative inline-flex items-center px-3 text-label font-medium whitespace-nowrap transition-colors",
              "focus-visible:outline-offset-[-2px] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5",
              active ? "text-primary after:bg-accent-ink" : "text-secondary hover:text-primary",
            )}
          >
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}

/** The sections as a bottom tab bar (below 768 px): icon and label, 44 px targets or more. */
function TabBar({ current, hiddenOnPhone }: { current: string | null; hiddenOnPhone: boolean }) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("nav.main")}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden",
        hiddenOnPhone && "max-sm:hidden",
      )}
    >
      <ul className="grid h-16 grid-cols-4">
        {SECTIONS.map(({ to, key, icon: Icon }) => {
          const active = current === to;
          return (
            <li key={to} className="flex">
              <Link
                to={to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center justify-center gap-1 text-caption font-medium transition-colors",
                  "focus-visible:outline-offset-[-2px]",
                  active ? "text-primary" : "text-secondary hover:text-primary",
                )}
              >
                <Icon size={20} aria-hidden className={active ? "text-accent-ink" : undefined} />
                <span className="max-w-full truncate px-1">{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Below 640 px on a studio screen: back, the title and the screen's own actions (SCREEN_MAP §2). */
function StudioBar({ config }: { config: StudioBarConfig }) {
  const { t, locale } = useI18n();
  const choose = useChooseLanguage();
  // The language stays one tap away on a studio screen too (ADR-0009): it joins the screen's actions.
  const languages: MenuItem[] = LOCALES.map((code) => ({
    id: `language-${code}`,
    group: t("language.label"),
    label: t(`language.name.${code}`),
    checked: locale === code,
    onSelect: () => choose(code),
  }));
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-canvas sm:hidden">
      <div className="flex h-12 items-center gap-1 px-1">
        <Link
          to={config.back.to}
          aria-label={config.back.label}
          title={config.back.label}
          className={iconButtonClass()}
        >
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <p className="min-w-0 flex-1 truncate text-label font-semibold text-primary" title={config.title}>
          {config.title}
        </p>
        <Menu
          label={t("nav.more")}
          iconOnly
          icon={<Ellipsis size={20} aria-hidden />}
          variant="quiet"
          items={[...config.actions, ...languages]}
        />
      </div>
    </header>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  const [studio, setStudio] = useState<StudioBarConfig | null>(null);
  const current = useMemo(() => sectionOf(pathname), [pathname]);

  return (
    <StudioBarContext.Provider value={setStudio}>
      {/* --shell-bottom: what is fixed at the bottom edge, so notices sit above it. */}
      <div
        className={cn(
          "flex min-h-dvh flex-col max-md:[--shell-bottom:calc(4rem+env(safe-area-inset-bottom))]",
          studio && "max-sm:[--shell-bottom:4rem]",
        )}
      >
        <SkipLink />
        <header className={cn("sticky top-0 z-30 border-b border-hairline bg-canvas", studio && "max-sm:hidden")}>
          <Container className="flex h-14 items-center gap-4 lg:gap-8">
            <Logo to="/dashboard" />
            <TopNav current={current} />
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <LanguageSwitch />
              <AccountMenu />
            </div>
          </Container>
        </header>
        {studio && <StudioBar config={studio} />}
        <ServiceStatus />
        <main
          id="main"
          tabIndex={-1}
          // The target of the skip link and of focus after navigation; it is not a control, so no ring.
          className={cn(
            "flex-1 focus-visible:outline-none max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]",
            studio && "max-sm:pb-0",
          )}
        >
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        </main>
        <TabBar current={current} hiddenOnPhone={Boolean(studio)} />
        <Toaster />
      </div>
    </StudioBarContext.Provider>
  );
}
