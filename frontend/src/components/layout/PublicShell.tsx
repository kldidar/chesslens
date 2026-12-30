import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import { LICENCE_URL, SOURCE_URL, THIRD_PARTY_LICENCES_URL } from "../../lib/links";
import { useMe } from "../../lib/queries";
import { AppearanceSwitch } from "../ui/AppearanceSwitch";
import { ButtonLink } from "../ui/Button";
import { Container } from "../ui/Layout";
import { Toaster } from "../ui/Toaster";
import { SkipLink } from "./AppShell";
import { LanguageSwitch } from "./LanguageSwitch";
import { Logo, LogoMark } from "./Logo";

const quietLink = "rounded-sm text-secondary transition-colors hover:text-primary";

/**
 * The public bar (SCREEN_MAP §2): 64 px from 768 px with the mark, "How it works", "Open source", the language
 * switch, "Sign in" and "Create account"; 56 px below it with the mark, the language switch and "Sign in". A
 * signed-in visitor gets "Open your games" instead. On the sign-in and sign-up pages the button that leads to the
 * page itself is left out.
 */
function PublicHeader({ appearance }: { appearance: boolean }) {
  const { t } = useI18n();
  const me = useMe();
  const { pathname } = useLocation();
  const signedIn = Boolean(me.data);
  return (
    <header className="border-b border-hairline bg-canvas">
      <Container className="flex h-14 items-center gap-3 md:h-16 md:gap-8">
        <Logo collapse />
        <nav aria-label={t("nav.site")} className="hidden items-center gap-6 text-label font-medium md:flex">
          <Link to="/#how-it-works" className={quietLink}>
            {t("nav.howItWorks")}
          </Link>
          <a href={SOURCE_URL} className={quietLink}>
            {t("nav.openSource")}
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {appearance && <AppearanceSwitch compact className="max-sm:hidden" />}
          <LanguageSwitch />
          {/* While the session check runs nothing is shown here, so "Sign in" never flashes for a signed-in user. */}
          {me.isPending ? null : signedIn ? (
            <ButtonLink to="/dashboard" size="sm" variant="secondary">
              {t("nav.openGames")}
            </ButtonLink>
          ) : (
            <>
              {pathname !== "/login" && (
                <ButtonLink to="/login" size="sm" variant="quiet">
                  {t("nav.signIn")}
                </ButtonLink>
              )}
              {pathname !== "/register" && (
                <ButtonLink
                  to="/register"
                  size="sm"
                  variant="primary"
                  className={pathname === "/login" ? undefined : "max-md:hidden"}
                >
                  {t("nav.createAccount")}
                </ButtonLink>
              )}
            </>
          )}
        </div>
      </Container>
    </header>
  );
}

/**
 * The mark, the licences, the source and the appearance choice; then the credits. When the bar already holds the
 * Appearance switch (from 640 px), the footer's copy is for phones only.
 */
function PublicFooter({ appearanceInBar }: { appearanceInBar: boolean }) {
  const { t } = useI18n();
  return (
    <footer className="border-t border-hairline">
      <Container className="flex flex-col gap-4 py-8 text-caption text-muted">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <span className="inline-flex items-center gap-2 text-label font-semibold text-secondary">
            <LogoMark size={16} />
            ChessLens
          </span>
          <nav aria-label={t("nav.footer")} className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href={LICENCE_URL} className={quietLink}>
              {t("footer.licence")}
            </a>
            <a href={SOURCE_URL} className={quietLink}>
              {t("footer.source")}
            </a>
            <a href={THIRD_PARTY_LICENCES_URL} className={quietLink}>
              {t("footer.thirdParty")}
            </a>
            <Link to="/design" className={quietLink}>
              {t("footer.design")}
            </Link>
          </nav>
          <AppearanceSwitch compact className={appearanceInBar ? "sm:hidden" : "sm:ml-auto"} />
        </div>
        <p>{t("footer.credits")}</p>
      </Container>
    </footer>
  );
}

/**
 * The frame of every page that needs no account: the landing page, sign-in and sign-up, password reset, shared
 * games, the design gallery and "not found". `appearance` puts the compact Appearance switch in the bar, for
 * pages people read for a while (a shared game, the gallery).
 */
export function PublicShell({
  children,
  appearance = false,
  className,
}: {
  children: ReactNode;
  appearance?: boolean;
  className?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <PublicHeader appearance={appearance} />
      <main id="main" tabIndex={-1} className={cn("flex flex-1 flex-col focus-visible:outline-none", className)}>
        {children}
      </main>
      <PublicFooter appearanceInBar={appearance} />
      <Toaster />
    </div>
  );
}
