import { useEffect, useRef } from "react";
import { useLocation, useMatches } from "react-router";
import { useI18n, type I18n } from "../../i18n/context";
import { useAccountLanguage } from "./language";

/** What a route declares in its `handle`. */
export interface RouteHandle {
  /** The page's name for the window title. */
  title?: (t: I18n["t"]) => string;
  /** A public page people read for a while: the Appearance switch joins the public bar. */
  appearance?: boolean;
}

/**
 * What every navigation needs, whichever shell draws the page (ADR-0017):
 * * the window title names the page ("Import — ChessLens"), in the interface language, so tabs, history and
 *   screen readers can tell pages apart (WCAG 2.4.2);
 * * after a move to another page, focus goes to the content (`#main`), so a screen reader starts reading the
 *   new page and the next Tab press starts at its top. The first page load keeps the browser's own focus;
 * * a signed-in user's saved language is applied (ADR-0009).
 */
export function RouteEffects() {
  const { t } = useI18n();
  const matches = useMatches();
  const { pathname } = useLocation();
  useAccountLanguage();

  const named = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title);
  const page = (named?.handle as RouteHandle | undefined)?.title?.(t);
  const title = page ? t("app.pageTitle", { page }) : t("app.title");
  useEffect(() => {
    document.title = title;
  }, [title]);

  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}
