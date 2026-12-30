import { createElement, Fragment, type ReactNode } from "react";
import { en, messagesFor, type En, type MessageKey, type Messages } from "./catalogue";
import { DEFAULT_LOCALE, type Locale } from "./locales";
import type { PluralEn, TagsIn, TextOf, VarsIn } from "./types";

type VarsOf<K extends MessageKey> = VarsIn<TextOf<En[K]>> | (En[K] extends PluralEn ? "count" : never);
type TagsOf<K extends MessageKey> = TagsIn<TextOf<En[K]>>;

/** The values a message needs: `count` is a number (it picks the plural form), the rest strings or numbers. */
export type ValuesOf<K extends MessageKey> = {
  readonly [V in VarsOf<K>]: V extends "count" ? number : string | number;
};
export type ArgsOf<K extends MessageKey> = [VarsOf<K>] extends [never] ? [] : [values: ValuesOf<K>];

/** Messages without `<tags>`, returned as plain strings. */
export type PlainKey = { [K in MessageKey]: [TagsOf<K>] extends [never] ? K : never }[MessageKey];
/** Messages with `<tags>`, rendered as React nodes. */
export type RichKey = Exclude<MessageKey, PlainKey>;
/** Plain messages that need no values, for places that hold a key rather than a call (tables of labels). */
export type SimpleKey = { [K in PlainKey]: ArgsOf<K> extends [] ? K : never }[PlainKey];

export type TagRenderers<K extends RichKey> = { readonly [T in TagsOf<K>]: (chunks: ReactNode) => ReactNode };

export interface Translator {
  /** A message as text. Numbers in values are formatted for the locale; strings are inserted as given. */
  t<K extends PlainKey>(key: K, ...args: ArgsOf<K>): string;
  /**
   * A message with inline elements, such as a link inside a sentence: `<link>Import a game</link>` is
   * rendered by `tags.link`. Values are inserted into the text after the tags are found, so a value that
   * looks like a tag (a player's name, for example) stays text.
   */
  rich<K extends RichKey>(key: K, tags: TagRenderers<K>, ...args: ArgsOf<K>): ReactNode;
}

type Values = Readonly<Record<string, string | number>>;

const TAG = /<(\w+)>([\s\S]*?)<\/\1>/g;
const VAR = /\{(\w+)\}/g;

/**
 * A translator for a language whose messages are loaded (`loadMessages`). Until they are, it speaks English
 * with English plural rules, so a sentence never mixes languages.
 */
export function createTranslator(locale: Locale): Translator {
  const fallback: Messages = en;
  const loaded = messagesFor(locale);
  const messages = loaded ?? fallback;
  const language = loaded ? locale : DEFAULT_LOCALE;
  const plural = new Intl.PluralRules(language);
  const numbers = new Intl.NumberFormat(language);

  const template = (key: string, values: Values | undefined): string => {
    const message = messages[key] ?? fallback[key];
    if (message === undefined) return key;
    if (typeof message === "string") return message;
    const count = values?.count;
    return (typeof count === "number" ? message[plural.select(count)] : undefined) ?? message.other ?? key;
  };

  const fill = (text: string, values: Values | undefined): string =>
    text.replace(VAR, (match, name: string) => {
      const value = values?.[name];
      if (value === undefined) return match;
      return typeof value === "number" ? numbers.format(value) : value;
    });

  return {
    t: (key, ...args) => fill(template(key, args[0]), args[0]),
    rich: (key, tags, ...args) => {
      const values = args[0];
      const text = template(key, values);
      const renderers = tags as Readonly<Record<string, (chunks: ReactNode) => ReactNode>>;
      const nodes: ReactNode[] = [];
      let last = 0;
      for (const match of text.matchAll(TAG)) {
        const [whole, name = "", inner = ""] = match;
        if (match.index > last) nodes.push(fill(text.slice(last, match.index), values));
        const render = renderers[name];
        nodes.push(render ? render(fill(inner, values)) : fill(inner, values));
        last = match.index + whole.length;
      }
      if (last < text.length) nodes.push(fill(text.slice(last), values));
      return createElement(Fragment, null, ...nodes);
    },
  };
}
