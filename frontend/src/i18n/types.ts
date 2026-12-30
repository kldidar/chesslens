/**
 * Types of the message catalogue (ADR-0015).
 *
 * English is the source: its messages are `as const` literals, so the compiler knows every key, every
 * `{placeholder}` and every `<tag>` in them. Russian must have the same keys, and each plural message needs
 * all four Russian forms (one, few, many, other), so a missing translation or form fails `npm run typecheck`.
 */

/** English plural forms, chosen with `Intl.PluralRules`. */
export type PluralEn = {
  readonly one: string;
  readonly other: string;
};

/** Russian plural forms: 1, 21 → one; 2–4, 22–24 → few; 0, 5–20, 25–30 → many; fractions → other. */
export type PluralRu = {
  readonly one: string;
  readonly few: string;
  readonly many: string;
  readonly other: string;
};

export type Message = string | PluralEn;
export type Source = { readonly [key: string]: Message };

/** The Russian side of a catalogue area: the same keys, a string for a string and four forms for a plural. */
export type Russian<S extends Source> = { readonly [K in keyof S]: S[K] extends string ? string : PluralRu };

/** The text of a message, all forms of a plural joined as a union. */
export type TextOf<M> = M extends string ? M : M extends PluralEn ? M["one"] | M["other"] : never;

/** `{name}` placeholders in a message text. */
export type VarsIn<S> = S extends `${string}{${infer Name}}${infer Rest}` ? Name | VarsIn<Rest> : never;

/** Opening `<tag>` names in a message text; closing tags are skipped. */
export type TagsIn<S> = S extends `${string}<${infer Name}>${infer Rest}`
  ? (Name extends `/${string}` ? never : Name) | TagsIn<Rest>
  : never;
