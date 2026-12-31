import { describe, expect, it } from "vitest";
import { AREAS, en } from "./catalogue";
import { RU_AREAS, ru } from "./ru";

type Forms = Readonly<Record<string, string>>;

const textsOf = (message: string | Forms): string[] =>
  typeof message === "string" ? [message] : Object.values(message);
const marks = (text: string): Set<string> => new Set([...text.matchAll(/\{\w+\}|<\/?\w+>/g)].map((match) => match[0]));
const union = (texts: string[]): Set<string> => new Set(texts.flatMap((text) => [...marks(text)]));

/**
 * Keys with no Russian words on purpose: names, symbols, notation. The product's name, each language's name in
 * itself (ADR-0009), an example address, and player names, which are shown as entered (ADR-0009 §8).
 */
const SAME_IN_BOTH = new Set([
  "common.playerWithRating",
  "common.none",
  "nav.site",
  "app.pageTitle",
  "language.name.en",
  "language.name.ru",
  "design.nav.demoEmail",
  "design.nav.demoGame",
]);

const enMessages: Readonly<Record<string, string | Forms>> = en;
const ruMessages: Readonly<Record<string, string | Forms>> = ru;

describe("message catalogue", () => {
  it("defines every key in one area only", () => {
    const sizes = Object.values(AREAS).map((area) => Object.keys(area.en).length);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(Object.keys(en).length);
  });

  it("has the same keys in English and Russian", () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  });

  it("keeps each Russian area beside its English area", () => {
    expect(Object.keys(RU_AREAS)).toEqual(Object.keys(AREAS));
    for (const [name, area] of Object.entries(AREAS)) {
      expect(Object.keys(RU_AREAS[name as keyof typeof RU_AREAS]).sort(), name).toEqual(Object.keys(area.en).sort());
    }
  });

  it.each(Object.keys(en))("%s: Russian keeps the placeholders and tags, and no text is empty", (key) => {
    const english = textsOf(enMessages[key] as string | Forms);
    const russian = textsOf(ruMessages[key] as string | Forms);
    expect([...english, ...russian].every((text) => text.trim().length > 0)).toBe(true);
    expect(union(russian)).toEqual(union(english));
    // Russian "one" also covers 21, 31, …, so every plural form must show the number when English does.
    if (typeof enMessages[key] !== "string" && union(english).has("{count}")) {
      for (const text of russian) expect(text).toContain("{count}");
    }
  });

  it.each(Object.keys(en).filter((key) => !SAME_IN_BOTH.has(key)))("%s is translated", (key) => {
    const english = textsOf(enMessages[key] as string | Forms).join(" ");
    const russian = textsOf(ruMessages[key] as string | Forms).join(" ");
    const words = (text: string) => text.replace(/\{\w+\}|<\/?\w+>/g, "");
    if (/[A-Za-z]{3}/.test(words(english))) expect(russian).not.toBe(english);
    if (/[A-Za-z]{3}/.test(words(english))) expect(words(russian)).toMatch(/[А-Яа-яЁё]/u);
  });
});
