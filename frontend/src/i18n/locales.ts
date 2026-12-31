/**
 * The interface languages (ADR-0009) and how the first one is chosen.
 *
 * Order: an explicit choice stored on this device, then the browser's preferred languages, then English.
 * `?lang=ru` or `?lang=en` in the address stores a choice. The shell's switch stores one too and, for a
 * signed-in user, saves it on the account, which then applies on every device (`components/layout/language.ts`,
 * ADR-0017; see `docs/frontend/FOUNDATION.md` §7).
 */

export const LOCALES = ["en", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

const STORAGE_KEY = "chesslens.locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** The first preferred language ChessLens speaks, matched by its primary subtag ("ru-RU" → "ru"). */
export function matchLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (isLocale(primary)) return primary;
  }
  return DEFAULT_LOCALE;
}

export function storedLocale(): Locale | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null; // storage disabled (private mode, blocked cookies)
  }
}

export function storeLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* the choice then lasts for this page only */
  }
}

/**
 * Reads `?lang=` once: a valid value is stored and the parameter is removed from the address, so a copied
 * link does not carry it. Returns the stored choice, if any.
 */
export function takeLocaleFromUrl(): Locale | null {
  const url = new URL(window.location.href);
  const requested = url.searchParams.get("lang");
  if (requested === null) return null;
  url.searchParams.delete("lang");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  if (!isLocale(requested)) return null;
  storeLocale(requested);
  return requested;
}

export function initialLocale(): Locale {
  return takeLocaleFromUrl() ?? storedLocale() ?? matchLocale(navigator.languages ?? [navigator.language]);
}
