/**
 * The message catalogue: every interface string in English and Russian (ADR-0009, ADR-0015).
 *
 * English lives in `messages/<area>.ts`, is the source of the keys and the fallback, and ships in the main
 * bundle. Each other language lives in `messages/<language>/<area>.ts`, is collected by `./<language>.ts` and
 * is loaded on demand with `loadMessages`, so a reader downloads only the language they read. `Russian<>`
 * makes the compiler reject a missing key or a missing plural form.
 */
import * as auth from "./messages/auth";
import * as common from "./messages/common";
import * as landing from "./messages/landing";
import * as library from "./messages/library";
import * as pgnImport from "./messages/import";
import * as chess from "./messages/chess";
import * as studio from "./messages/studio";
import * as sharing from "./messages/sharing";
import * as video from "./messages/video";
import * as insights from "./messages/insights";
import * as settings from "./messages/settings";
import * as design from "./messages/design";
import { DEFAULT_LOCALE, type Locale } from "./locales";

/** Every area, for the test that no key is defined in two of them. */
export const AREAS = {
  common,
  auth,
  landing,
  library,
  pgnImport,
  chess,
  studio,
  sharing,
  video,
  insights,
  settings,
  design,
} as const;

export const en = {
  ...common.en,
  ...auth.en,
  ...landing.en,
  ...library.en,
  ...pgnImport.en,
  ...chess.en,
  ...studio.en,
  ...sharing.en,
  ...video.en,
  ...insights.en,
  ...settings.en,
  ...design.en,
} as const;

export type En = typeof en;
export type MessageKey = keyof En & string;
export type PluralForms = Readonly<Partial<Record<Intl.LDMLPluralRule, string>>>;
/** A loaded catalogue, as the translator reads it. */
export type Messages = Readonly<Record<string, string | PluralForms>>;

/** The other languages' catalogues, each in its own chunk. */
const LOADERS: Readonly<Record<Exclude<Locale, "en">, () => Promise<Messages>>> = {
  ru: () => import("./ru").then((module) => module.ru),
};

const loaded = new Map<Locale, Messages>([[DEFAULT_LOCALE, en]]);

/** The messages of a language, or undefined while they have not been loaded. */
export function messagesFor(locale: Locale): Messages | undefined {
  return loaded.get(locale);
}

/** Loads a language's messages once; later calls resolve at once. A failed download can be retried. */
export async function loadMessages(locale: Locale): Promise<void> {
  if (locale === "en" || loaded.has(locale)) return;
  loaded.set(locale, await LOADERS[locale]());
}

/** Forgets the loaded languages other than English, so a test can exercise the loading path. */
export function forgetLoadedMessages(): void {
  for (const locale of loaded.keys()) if (locale !== DEFAULT_LOCALE) loaded.delete(locale);
}
