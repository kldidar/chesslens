import { useEffect, useRef } from "react";
import { useI18n } from "../../i18n/context";
import { isLocale, type Locale } from "../../i18n/locales";
import { useMe, useUpdateMe } from "../../lib/queries";
import { notify } from "../../state/notifications";

/**
 * Switches the interface language. Signed in, the choice is also saved on the account so it follows the user to
 * other devices; if that fails the language still changes here and a notice says it was not saved.
 */
export function useChooseLanguage(): (next: Locale) => void {
  const { t, locale, setLocale } = useI18n();
  const me = useMe();
  const update = useUpdateMe();
  // The notice is written after the switch, so it must use the new language's messages.
  const latest = useRef(t);
  useEffect(() => {
    latest.current = t;
  }, [t]);
  return (next: Locale) => {
    if (next === locale) return;
    setLocale(next);
    if (me.data) {
      update.mutate({ language: next }, { onError: () => notify("error", latest.current("language.saveFailed")) });
    }
  };
}

/**
 * Follows the account's language (ADR-0009): when a signed-in user's saved language arrives or changes, the
 * interface switches to it. It acts only on a change, so a choice made on this device while the save is in
 * flight, or after it failed, is not undone. An account without a saved language leaves the device's choice.
 */
export function useAccountLanguage() {
  const { locale, setLocale } = useI18n();
  const saved = useMe().data?.language;
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!saved) {
      seen.current = null;
      return;
    }
    if (saved === seen.current) return;
    seen.current = saved;
    if (isLocale(saved) && saved !== locale) setLocale(saved);
    // Only a change of the saved language should act, not a change made on this device.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);
}
