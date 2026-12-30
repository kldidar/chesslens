/**
 * The Appearance setting (DESIGN_DIRECTION §2, ADR-0016): Graphite, Paper, or System (follow the device).
 *
 * It belongs to the device, not the account: a coach may use Paper on a projector and Graphite at home.
 * public/appearance.js applies the stored choice before the first paint; this module reads and changes it
 * afterwards. Graphite is the default, except on public share pages, which follow the viewer's system
 * setting because the viewer has no account and often reads on a phone at night.
 */
import { useSyncExternalStore } from "react";
import { CANVAS } from "../styles/tokens.gen";

export const APPEARANCES = ["graphite", "paper", "system"] as const;
export type Appearance = (typeof APPEARANCES)[number];
/** What is on screen: System resolves to one of these. */
export type Theme = Exclude<Appearance, "system">;

export const APPEARANCE_KEY = "chesslens.appearance";
const CHANGE_EVENT = "chesslens:appearance";

export function isAppearance(value: unknown): value is Appearance {
  return typeof value === "string" && (APPEARANCES as readonly string[]).includes(value);
}

export function defaultAppearance(pathname: string = window.location.pathname): Appearance {
  return pathname.startsWith("/s/") ? "system" : "graphite";
}

function stored(): Appearance | null {
  try {
    const value = window.localStorage.getItem(APPEARANCE_KEY);
    return isAppearance(value) ? value : null;
  } catch {
    return null;
  }
}

/** The appearance in effect: the attribute the boot script set, or the stored choice, or the default. */
export function readAppearance(): Appearance {
  const attribute = document.documentElement.getAttribute("data-theme");
  return isAppearance(attribute) ? attribute : (stored() ?? defaultAppearance());
}

const lightScheme = () => window.matchMedia("(prefers-color-scheme: light)");

export function resolveTheme(appearance: Appearance): Theme {
  if (appearance !== "system") return appearance;
  return lightScheme().matches ? "paper" : "graphite";
}

/** Puts an appearance on the page: the theme attribute and the browser's toolbar colour. */
function apply(appearance: Appearance) {
  document.documentElement.setAttribute("data-theme", appearance);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", CANVAS[resolveTheme(appearance)]);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Stores and applies the reader's choice. */
export function setAppearance(appearance: Appearance) {
  try {
    window.localStorage.setItem(APPEARANCE_KEY, appearance);
  } catch {
    // Not stored (storage blocked), but still applied for this page.
  }
  apply(appearance);
}

/**
 * Called once at start-up: keeps the toolbar colour right when the system scheme changes, and follows a
 * choice made in another tab.
 */
export function startAppearance(): () => void {
  apply(readAppearance());
  const onScheme = () => apply(readAppearance());
  const onStorage = (event: StorageEvent) => {
    if (event.key === APPEARANCE_KEY) apply(isAppearance(event.newValue) ? event.newValue : defaultAppearance());
  };
  const media = lightScheme();
  media.addEventListener("change", onScheme);
  window.addEventListener("storage", onStorage);
  return () => {
    media.removeEventListener("change", onScheme);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribe(onChange: () => void) {
  const media = lightScheme();
  window.addEventListener(CHANGE_EVENT, onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    media.removeEventListener("change", onChange);
  };
}

/** The reader's choice, the theme it shows right now, and a setter. */
export function useAppearance(): { appearance: Appearance; theme: Theme; setAppearance: (a: Appearance) => void } {
  const appearance = useSyncExternalStore(subscribe, readAppearance, () => "graphite" as const);
  const theme = useSyncExternalStore(
    subscribe,
    () => resolveTheme(readAppearance()),
    () => "graphite" as const,
  );
  return { appearance, theme, setAppearance };
}
