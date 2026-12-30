# ADR-0009 — Interface languages: English and Russian in release 1

**Status:** accepted · 2026-12-26 (roadmap Day 04). The catalogue chosen under §3 and the language order
used until the account setting exists are recorded in [ADR-0015](0015-frontend-foundation-and-i18n.md)
(Day 09).

## Context
On 2026-12-26 the owner decided that release 1 ships in **English and Russian**. Today ChessLens is
English only:
* the React app has hard-coded English strings and no message catalogue; the one locale-aware call is
  `Intl.RelativeTimeFormat` in `frontend/src/lib/format.ts`;
* Django runs with `LANGUAGE_CODE = "en-us"` and translates nothing;
* the AI coach's system prompt (`backend/apps/ai_coach/prompts.py`) and its deterministic fallback
  write English;
* the video renderer uses Inter, Fraunces and JetBrains Mono (`render.py`), and Fraunces has no Cyrillic
  glyphs.

The design direction (ADR-0010) already requires that every face covers Latin and Cyrillic.

## Decision
1. **Every interface string exists in English and Russian.** English is the source language and the
   fallback when a translation is missing.
2. **Choosing the language:**
   * signed out: the browser's preferred languages, otherwise English;
   * signed in: a language setting on the account, stored on the server so that coach explanations and
     videos rendered later use it too;
   * a language switch in the shell (Day 11).

   The account setting changes `/api/auth/me/`, so `docs/api/API_CONTRACT.md` is updated in the same
   change.
3. **Frontend catalogue requirements** (the library is chosen on Day 09 and must pass the permissive
   licence gate of ADR-0008):
   * typed message keys, so a missing key fails `npm run typecheck`;
   * plural rules from `Intl.PluralRules`, because Russian needs one, few and many forms;
   * numbers, dates and relative times formatted with `Intl` in the active locale (`87,4 %` in Russian);
   * no sentences built by concatenating fragments.
4. **API errors stay code-first.** The API keeps returning a stable `error.code` (the catalogue in the
   API contract). The client maps each code to a translated message. The server's `message` stays in
   English for logs and developers.
5. **Chess notation is not translated.** Moves are shown in English SAN in both languages, and PGN
   import and export stay standard. Mixing letter systems in one game record causes copy-and-paste
   errors. Piece names in prose are translated ("конь"). Figurine notation is a later option.
6. **The AI coach writes in the user's language.** Engine facts (moves in SAN, evaluations, lines) are
   language-independent, so the validator keeps checking the same facts. The deterministic fallback gets
   Russian templates. An explanation is labelled engine-verified only when the validator passed it, in
   either language (Days 38 and 39).
7. **Videos use the language chosen at render time** for titles and captions. The renderer's fonts must
   cover Cyrillic (Day 44).
8. **User data is shown as entered:** player names, events and comments from PGN are never translated.
9. **Layouts budget for longer text.** Russian strings are often noticeably longer than English ones.
   Labels must wrap or truncate with a tooltip, never overflow. The visual audit (Day 49) and the journey
   E2E (Day 52) run in both languages.

## Consequences
* Every new string needs two versions, and Russian copy needs review by a fluent speaker before release
  (by default the owner).
* The work lands on Days 09 (foundation), 11 (switch), 38–39 (coach), 44 (video), 49 and 52 (QA). The
  status table in `IMPLEMENTATION_PLAN.md` lists it per day. The extra scope is tracked as R-18 in
  `docs/RISK_REGISTER.md`.
* Insights copy must stay honest in both languages: "observation", "pattern" and "trend" keep their
  statistical meaning in translation (`docs/analytics-methodology.md`).
