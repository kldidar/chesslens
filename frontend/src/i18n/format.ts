/**
 * Numbers, dates, sizes and lists in the reader's locale (ADR-0009, F-05-3).
 *
 * Formatting follows the browser's own variant of the interface language when there is one (en-GB writes
 * "17 Mar 2024", en-US "Mar 17, 2024"); otherwise the interface language itself. Engine evaluations are
 * chess notation and keep a decimal point in every language: they are formatted in `lib/eval.ts`, not here.
 */
import type { Locale } from "./locales";
import type { Translator } from "./translate";

export interface Formatters {
  /** The BCP 47 tag used for formatting, such as "en-GB" or "ru". */
  readonly tag: string;
  number(value: number, options?: Intl.NumberFormatOptions): string;
  /** A percentage given on a 0–100 scale; "–" when there is no value. */
  percent(value: number | null | undefined, digits?: number): string;
  /** A date and time from the API (ISO 8601), as a calendar date. */
  date(iso: string): string;
  /** A date and time from the API, with the time of day. */
  dateTime(iso: string): string;
  /** How long ago (or from now), in words: "5 minutes ago", "вчера". Older than 30 days: the date. */
  relative(iso: string, now?: number): string;
  /** A calendar day sent as "YYYY-MM-DD", shown without any time-zone shift; anything else is returned as is. */
  day(isoDate: string): string;
  /** A PGN date ("2024.03.17", "1858.??.??", "????.??.??") as far as it is known; null when unknown. */
  pgnDate(date: string): string | null;
  /** A file size, in binary kilobytes or megabytes; "—" when unknown. */
  bytes(bytes: number | null | undefined): string;
  /** "a, b and c" / "a, b и c". */
  list(items: readonly string[]): string;
}

/** The browser's variant of the interface language, if it lists one ("en-GB" for English); else the language. */
export function formattingTag(locale: Locale, languages: readonly string[]): string {
  for (const tag of languages) {
    if (tag.toLowerCase().split(/[-_]/)[0] !== locale) continue;
    try {
      return Intl.getCanonicalLocales(tag)[0] ?? locale;
    } catch {
      return locale; // malformed tag
    }
  }
  return locale;
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 30],
];

export function createFormatters(locale: Locale, languages: readonly string[], t: Translator["t"]): Formatters {
  const tag = formattingTag(locale, languages);
  const plain = new Intl.NumberFormat(tag);
  const percents = new Map<number, Intl.NumberFormat>();
  const dates = new Intl.DateTimeFormat(tag, { dateStyle: "medium" });
  const dateTimes = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" });
  const relatives = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
  const lists = new Intl.ListFormat(tag, { type: "conjunction" });
  const oneDecimal = new Intl.NumberFormat(tag, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });

  const pgnParts = {
    full: new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
    month: new Intl.DateTimeFormat(tag, { month: "short", year: "numeric", timeZone: "UTC" }),
  };

  return {
    tag,
    number: (value, options) => (options ? new Intl.NumberFormat(tag, options).format(value) : plain.format(value)),
    percent: (value, digits = 1) => {
      if (value === null || value === undefined || Number.isNaN(value)) return "–";
      let format = percents.get(digits);
      if (!format) {
        format = new Intl.NumberFormat(tag, {
          style: "percent",
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        });
        percents.set(digits, format);
      }
      return format.format(value / 100);
    },
    date: (iso) => dates.format(new Date(iso)),
    dateTime: (iso) => dateTimes.format(new Date(iso)),
    relative: (iso, now = Date.now()) => {
      let amount = Math.round((new Date(iso).getTime() - now) / 1000);
      for (const [unit, size] of UNITS) {
        if (Math.abs(amount) < size) return relatives.format(amount, unit);
        amount = Math.round(amount / size);
      }
      return dates.format(new Date(iso));
    },
    day: (isoDate) => {
      const [year, month, day] = isoDate.split("-").map(Number);
      if (!year || !month || !day) return isoDate;
      return pgnParts.full.format(Date.UTC(year, month - 1, day));
    },
    pgnDate: (date) => {
      if (!date || date.startsWith("????")) return null;
      const [y, m, d] = date.split(".");
      const year = Number.parseInt(y ?? "", 10);
      if (!Number.isFinite(year)) return null;
      const month = m && !m.startsWith("?") ? Number.parseInt(m, 10) : Number.NaN;
      if (!(month >= 1 && month <= 12)) return String(year);
      const day = d && !d.startsWith("?") ? Number.parseInt(d, 10) : Number.NaN;
      if (!(day >= 1 && day <= 31)) return pgnParts.month.format(Date.UTC(year, month - 1, 1));
      return pgnParts.full.format(Date.UTC(year, month - 1, day));
    },
    bytes: (bytes) => {
      if (bytes === null || bytes === undefined) return "—";
      if (bytes < 1024 * 1024) return t("unit.kb", { value: whole.format(Math.max(1, Math.round(bytes / 1024))) });
      return t("unit.mb", { value: oneDecimal.format(bytes / (1024 * 1024)) });
    },
    list: (items) => lists.format(items),
  };
}
