import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { loadMessages, messagesFor } from "./catalogue";
import { createI18n, I18nContext } from "./context";
import { DEFAULT_LOCALE, initialLocale, storeLocale, type Locale } from "./locales";

/**
 * Holds the interface language for the whole app. `locale` fixes the starting language (main.tsx passes the
 * one it preloaded; tests pass their own); otherwise it is chosen by `initialLocale()`.
 *
 * A language whose messages are not loaded yet is fetched first; until it arrives the interface stays in the
 * language it was in (English at the start), so no screen mixes two languages. The page's `lang` attribute follows
 * the language shown, so screen readers pronounce the text with the right voice and API requests ask for
 * field messages in it (`lib/api.ts`). The window title belongs to the
 * route (components/layout/RouteEffects.tsx), which writes it in the same language.
 */
export function I18nProvider({ locale: start, children }: { locale?: Locale; children: ReactNode }) {
  const [wanted, setWanted] = useState<Locale>(() => start ?? initialLocale());
  const [shown, setShown] = useState<Locale>(() => (messagesFor(wanted) ? wanted : DEFAULT_LOCALE));

  useEffect(() => {
    if (wanted === shown) return;
    let current = true;
    loadMessages(wanted).then(
      () => current && setShown(wanted),
      () => console.warn(`Interface messages for "${wanted}" could not be loaded; keeping "${shown}".`),
    );
    return () => {
      current = false;
    };
  }, [wanted, shown]);

  const setLocale = useCallback((next: Locale) => {
    storeLocale(next);
    setWanted(next);
    if (messagesFor(next)) setShown(next); // already loaded: switch in the same render
  }, []);
  const value = useMemo(() => createI18n(shown, setLocale), [shown, setLocale]);

  useEffect(() => {
    document.documentElement.lang = shown;
  }, [shown]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
