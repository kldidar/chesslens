/**
 * Labels for values the server sends as plain strings (how a game ended, a tactical motif, a fallback reason).
 * The types allow any string, so the key is checked at runtime.
 */
import { en } from "./catalogue";
import type { SimpleKey, Translator } from "./translate";

/** The key itself when the catalogue has a plain message under it, otherwise null. */
export function knownKey(key: string): SimpleKey | null {
  return typeof (en as Record<string, unknown>)[key] === "string" ? (key as SimpleKey) : null;
}

export type LabelGroup = "final" | "motif";

/** A translated label; an unknown value is shown readable ("some_value" → "some value") rather than as a key. */
export function enumLabel(group: LabelGroup, value: string, t: Translator["t"]): string {
  const key = knownKey(`${group}.${value}`);
  return key ? t(key) : value.replaceAll("_", " ");
}
