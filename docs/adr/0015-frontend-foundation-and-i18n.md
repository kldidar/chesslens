# ADR-0015 — Frontend foundation: message catalogue, locale, errors and build guards

**Status:** accepted · 2026-12-30 (roadmap Day 09). How the pieces fit together day to day is in
[`docs/frontend/FOUNDATION.md`](../frontend/FOUNDATION.md).

## Context
Day 09 asks for a maintainable React and TypeScript foundation: Vite, strict TypeScript, routing, an API
client, environment configuration, an error boundary, a server-state and a UI-state strategy, tests, lint
and format rules, and route-level lazy loading. The acceptance criteria are a frontend shell connected to
the backend health endpoint, passing typecheck, tests and build, and no secrets in client variables.

Most of this already existed and works: Vite 8, TypeScript 6 in strict mode, a data router with every page
loaded lazily, a route error element, a same-origin `fetch` client with CSRF handling, TanStack Query for
server data and one zustand store for the analysis workspace. The gaps were:

* **No formatter.** Style was whatever the last editor wrote.
* **No message catalogue.** ADR-0009 ships release 1 in English and Russian and leaves the library choice
  to this day. Every string was hard-coded English, and numbers and dates were formatted with the
  browser's locale (`toLocaleString(undefined)`), so an English sentence could carry Russian digits.
* **The server's English reached the screen.** Errors showed `error.message` from the API. Server enum
  values (game endings, motifs, presets, insight categories) were labelled with English tables in the
  components, and the Insights sentences arrived as English text from the server.
* **The shell did not use the health endpoint.** A stopped worker or a missing engine showed up only when
  an action failed.
* **Nothing stopped a secret from reaching the bundle.** Vite copies every `VITE_*` variable it can see into
  the JavaScript it ships.

## Decision
1. **A small typed catalogue of our own, not a library.** The needs are two languages, typed keys,
   CLDR plurals and inline elements inside sentences. `src/i18n/translate.ts` and `types.ts` do this in about
   a hundred lines on top of `Intl.PluralRules`, and add no dependency to the browser bundle, so the licence
   gate of ADR-0008 has nothing new to check. Template-literal types read each English message, so a
   misspelt key, a missing `{value}` or a missing tag renderer fails `npm run typecheck`.
   i18next and FormatJS were the alternatives. Both are permissively licensed, but typed keys need
   declaration merging or code generation there, and their message formats (ICU in FormatJS, i18next's own
   with plugins) bring parsers and options that two languages do not need. What we give up: ICU `select` and ordinals, extraction tooling and translation-platform formats.
   A third language or outside translators reopen this decision.
2. **Message format.** `{name}` inserts a value (numbers are formatted for the locale; strings, such as
   ratings, as given). `<tag>…</tag>` marks an inline element that the caller renders (`rich()`); values are
   inserted after the tags are found, so a player called `<b>` stays text. A plural message is an object of
   CLDR categories. English is the source of the keys; `Russian<En>` requires every key and the four Russian
   forms (one, few, many, other) for every plural.
3. **One area per file, one file per language.** English is in `messages/<area>.ts`, Russian in
   `messages/ru/<area>.ts`. Tests check that both languages have the same keys area by area, the same
   placeholders and tags, `{count}` in every Russian plural form, and that each message is translated.
4. **English ships in the main bundle; other languages load on demand.** `loadMessages("ru")` fetches the
   Russian chunk. `main.tsx` loads the reader's language before the first render, so Russian readers never
   see English flash by. The provider keeps the current language until the next one has loaded, so no
   screen mixes the two.
5. **Choosing the language:** a choice stored on this device, then `?lang=ru` or `?lang=en` in the address
   (stored, then removed from the address), then the browser's preferred languages, then English. The
   account setting and the visible switch are Day 11 (ADR-0009 §2).
6. **Formatting** goes through `useI18n().fmt`, built on `Intl` with the browser's own variant of the
   interface language when it lists one (en-GB dates for a British browser), otherwise the language itself.
   Percentages and accuracy follow the locale (`87,4 %` in Russian). Engine evaluations are chess notation and
   keep a decimal point in every language (`+1.25`, `M3`; F-05-3). Calendar days from the API (`YYYY-MM-DD`)
   are shown without a time-zone shift.
7. **Errors are shown by code.** `errorText(error)` maps `ApiError.code` to `error.code.<code>`, a screen can
   override a code with a more precise message, and anything unknown becomes a general message. The server's
   `message` is never shown (ADR-0009 §4).
8. **Server values are labelled on the client.** Enum values from the API (game endings, motifs, presets,
   insight categories) are catalogue keys. A value the client does not know is shown as readable server
   text, never as a raw key. Insights sentences are rebuilt from the report's numbers with the same rules as
   `backend/apps/analytics/report.py`, so they follow the interface language. The server's English stays the
   fallback for a category the client does not know.
9. **A lint rule keeps strings in the catalogue.** `chesslens/no-ui-literals` (an error) reports words in
   JSX text, in text attributes and label properties, and in `confirm()`/`alert()`. Text without letters
   and an allow list of names (ChessLens, Stockfish, PGN, Elo…) pass. Tests and message files are exempt.
10. **Prettier formats everything:** print width 120, otherwise Prettier's defaults, which match the
    double quotes and semicolons the code already used. `npm run format:check` runs in CI.
    The one formatting commit is listed in `.git-blame-ignore-revs`.
11. **The shell reads the health endpoint.** `ServiceStatus` polls `/api/health/ready/` (every minute while
    healthy, every 20 seconds otherwise) and lists what is unavailable in a polite status region under the
    header. It blocks nothing, because the pages that still work should stay usable.
12. **The client gets no configuration from the environment, and the build enforces it.** `envDir` is
    pinned to `frontend/` and `envPrefix` to `VITE_`. The `client-env-guard` plugin fails the build when a
    `VITE_*` variable is not on its allow list (empty today) or looks like a secret, and when an emitted file
    contains the value of a secret-looking variable from the environment or from the backend's `.env`.
    Its messages name the variable and the file, never the value.
13. **What stays as it was:** lazy routes, the route error element, the API client, the query rules (no
    retry on 4xx, two retries otherwise, polling only while a job runs, `not_authenticated` clears the cached
    user) and zustand only for the workspace's shared state.

## Consequences
* The main bundle grows from 385.7 kB to 431.2 kB (121.7 → 136.5 kB gzip), mostly the English catalogue
  (664 messages) and the i18n code. Russian is a separate 66.4 kB chunk (16.8 kB gzip). The Day 50
  performance baseline in the plan is updated.
* Every new string needs both languages; the compiler and the catalogue tests refuse a gap. The Russian copy
  still needs review by a fluent speaker before release (ADR-0009).
* The per-message catalogue checks are 1,329 of the 1,543 frontend tests.
* Still English from the server, each with its day:
  * DRF field validation messages, such as password rules (Day 11, with the account language);
  * coach explanation text and the difficulty reason (Days 38–39);
  * motif descriptions in a moment, the featured-moment kinds in the video studio and the text inside a
    rendered video (Day 44);
  * Insights sentences for a category the client does not know.
* A client-side Insights sentence can differ from the server's by one in the last digit at a .5 boundary,
  because `Intl` and Python round halves differently. Both show the same measured counts.
* If the client ever needs configuration (a public docs URL, say), its `VITE_` name goes on the guard's
  allow list in the same change, with a reason.
