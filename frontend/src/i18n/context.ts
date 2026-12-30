import { createContext, useContext } from "react";
import { errorText, jobErrorText, type ErrorOverrides } from "./errors";
import { createFormatters, type Formatters } from "./format";
import { DEFAULT_LOCALE, type Locale } from "./locales";
import { createTranslator, type Translator } from "./translate";

export interface I18n extends Translator {
  readonly locale: Locale;
  readonly fmt: Formatters;
  /** A translated message for an API error (see `errors.ts`). */
  errorText(error: unknown, overrides?: ErrorOverrides): string;
  /** A translated message for a failed job's `error.code`, or null for an unknown code. */
  jobErrorText(code: string | null | undefined): string | null;
  /** Switches the interface language and remembers the choice on this device. */
  setLocale(locale: Locale): void;
}

function browserLanguages(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

export function createI18n(
  locale: Locale,
  setLocale: (locale: Locale) => void,
  languages: readonly string[] = browserLanguages(),
): I18n {
  const translator = createTranslator(locale);
  return {
    ...translator,
    locale,
    fmt: createFormatters(locale, languages, translator.t),
    errorText: (error, overrides) => errorText(error, translator.t, overrides),
    jobErrorText: (code) => jobErrorText(code, translator.t),
    setLocale,
  };
}

/** Outside a provider (in component tests, for example) the interface is English. */
export const I18nContext = createContext<I18n>(createI18n(DEFAULT_LOCALE, () => {}));

export function useI18n(): I18n {
  return useContext(I18nContext);
}
