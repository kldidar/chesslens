# Frontend foundation

How the React app is put together and the rules for adding to it. The decisions and their reasons are in
[ADR-0015](../adr/0015-frontend-foundation-and-i18n.md) (catalogue, locale, errors, guards),
[ADR-0009](../adr/0009-interface-languages.md) (English and Russian) and
[ADR-0003](../adr/0003-frontend-chessboard-and-rules.md) (board and chess rules).

## 1. Stack and layout

React 19, TypeScript 6 (`strict`, `noUncheckedIndexedAccess` and the rest in `tsconfig.app.json`), Vite 8,
React Router 8 (data router), TanStack Query 5, zustand, Tailwind 4, Vitest, Testing Library, Playwright,
ESLint and Prettier.

| Folder | Holds |
|---|---|
| `src/pages/` | one component per route, each loaded lazily |
| `src/components/` | screen parts by area (`analysis`, `board`, `insights`, `layout`, `sharing`, `ui`, `video`); `ui/` holds the design system's primitives ([DESIGN_SYSTEM.md](../design/DESIGN_SYSTEM.md)) |
| `src/lib/` | the API client, queries, health, chess helpers, language-neutral formatting (`format.ts`) |
| `src/state/` | the workspace store and its keyboard shortcuts |
| `src/i18n/` | the message catalogue, translator, formatters, error mapping, language choice |
| `src/styles/` | `index.css` (page-wide styles) and the generated `tokens.css` and `tokens.gen.ts` |
| `src/test/` | the shared test setup |
| `tooling/` | build plugins, lint rules and the token generator, each with its own tests |
| `e2e/` | Playwright journeys against the real stack |

## 2. Commands

```bash
npm run dev            # http://127.0.0.1:5173, proxies /api and /django-admin to CHESSLENS_BACKEND_URL (default :8000)
npm run typecheck      # tsc -b: the app, and the tooling and Playwright code
npm run lint           # ESLint, including chesslens/no-ui-literals
npm run format         # Prettier, writes
npm run format:check   # Prettier, checks (CI)
npm run tokens         # regenerate the CSS, JS values, icons and video palette from docs/design/tokens.json
npm test               # Vitest
npm run build          # production bundle + licence notices; fails on a copyleft package or an exposed secret
npm run e2e            # Playwright against a running stack (README, "Tests")
```

After cloning, `git config blame.ignoreRevsFile .git-blame-ignore-revs` hides the one formatting commit
from `git blame`. GitHub reads the file on its own.

## 3. Routing and loading

* `App.tsx` builds one data router. Every page except sign-in and "not found" is a `lazy()` import wrapped
  in `<Suspense fallback={<PageLoader delayMs={200} />}>`, so each route is its own chunk and a fast load
  shows no spinner. Heavy parts (the board, the charts, the video studio) load with the page that uses them.
* Two layout routes frame the pages (ADR-0017): `AppShell` (top bar, tab bar, studio bar, account menu) for
  signed-in pages and `PublicShell` (public bar and footer) for the rest. A route's `handle` gives its window
  title, `title: (t) => t("…")`, and `appearance: true` for a public page that shows the Appearance switch in
  its bar. `RouteEffects` sets the title, moves focus to `#main` after a change of path and applies the
  account's language. A studio page puts its bar on phones with `useStudioBar(config)`.
* Results that are not visible where the person is (something deleted, a setting not saved) are told with
  `notify(tone, text)` from `state/notifications.ts`; the shell's `Toaster` shows them. Form errors stay
  next to their fields.
* A render error anywhere under the router shows `RouteError`: a message in the reader's language and a
  reload button. Details go to the console in development only.
* `RequireAuth` guards the signed-in routes from inside the shell's `<main>`, so the frame is drawn at once.
  It waits for `/api/auth/me/` and sends a signed-out reader to `/login?next=…`, so they come back to where
  they were going.

## 4. Talking to the API

* `lib/api.ts` is the only `fetch` for the API: same origin, the Django session cookie, and the
  `csrftoken` cookie echoed in `X-CSRFToken` for unsafe methods. A `csrf_failed` answer is retried once with
  a fresh token (ADR-0013). Every request sends `Accept-Language` with the page's language (`<html lang>`), so
  the server writes field messages in `details` in it (ADR-0017).
* Failures become `ApiError` with `status`, `code`, `details` and `fieldErrors`. Show them with
  `useI18n().errorText(error)`, never with `error.message`: the message is English text for developers.
  A screen can make a code more precise with an override, as the import page does for `not_found`.
* A failed job's `error.code` goes through `jobErrorText(code)`, which returns null for a code the client
  does not know, so the caller chooses the fallback.
* `api.getAll` follows `next` links for the few lists the client needs whole (ADR-0012).

## 5. Server state: TanStack Query

* All server data goes through hooks in `lib/queries.ts`. Query keys come from the `keys` object there,
  never from strings in components, so invalidation finds them.
* Freshness by kind of data:
  * results that never change once made (presets, a finished analysis's report, an engine probe of a
    position, a public share): `staleTime: Infinity`;
  * data that changes rarely (the signed-in user, the coach's availability, a game, a video plan): one to
    five minutes;
  * lists the user changes from this app: refetched when used, and invalidated by the mutations;
  * running jobs (analysis, explanations, renders): polled every 0.7–1.5 s while active, then not at all.
* No retry on a 4xx answer; up to two retries otherwise. `refetchOnWindowFocus` is off except for the
  service status.
* A `not_authenticated` error on any query clears the cached user, so `RequireAuth` sends the reader to sign
  in instead of leaving broken screens.

## 6. UI state

* Component state first. Lift it only as far as the components that share it.
* A zustand store only for state that distant components share and change at the rate of a keypress: the
  analysis workspace (`state/workspace.ts`: the shown ply, orientation, autoplay, board view, an
  exploration line). Board, move list, graph, engine panel and shortcuts all read it, which keeps them in
  step.
* Server data never goes into a store; it stays in the query cache.
* `localStorage` holds the language choice (`chesslens.locale`) and the Appearance (`chesslens.appearance`).
  Preferences that should follow the user (language, board theme, explanation level) are saved on the
  account.
* The notices are the second zustand store (`state/notifications.ts`): any code can report a result, and one
  component shows it.

## 7. Interface text

Release 1 speaks English and Russian. No interface text is written in a component.

**Adding a string**
1. Add the key to the area's English file, `src/i18n/messages/<area>.ts`, and to the Russian file,
   `src/i18n/messages/ru/<area>.ts`. The compiler refuses a key missing from either.
2. Use it: `const { t } = useI18n(); t("library.title")`.
3. A new area needs a line in `AREAS` in `catalogue.ts`, and in `RU_AREAS` and `ru` in `ru.ts`.

**Message forms**

| Need | English message | Call |
|---|---|---|
| A value | `"Signed in as {email}"` | `t("settings.signedInAs", { email })` |
| A count | `{ one: "{count} move", other: "{count} moves" }` | `t("library.moves", { count })` |
| An element inside a sentence | `"Already have an account? <link>Sign in</link>"` | `rich("auth.haveAccount", { link: (text) => <Link to="/login">{text}</Link> })` |

Russian plurals need `one`, `few`, `many` and `other`, and each form shows `{count}` (21 takes the "one"
form in Russian). A value that is a number is formatted for the locale; pass a rating or a year as a string
so it is not grouped ("2,850"). Never build a sentence from pieces: word order differs between the languages.

**Numbers, dates and sizes** come from `useI18n().fmt`: `number`, `percent`, `date`, `dateTime`, `relative`,
`day` (a `YYYY-MM-DD` from the API), `pgnDate`, `bytes` and `list`. Engine evaluations are notation and keep a
decimal point in every language: use `formatEval` and `describeEval` from `lib/eval.ts`. Clock times and
durations (`formatClock`, `formatDuration` in `lib/format.ts`) read the same in both languages.

**Values from the server** (a game's ending, a motif, a preset, an insight category) are labelled with
`enumLabel(group, value, t)` or a `knownKey()` lookup, so a value the client does not know yet is shown as
readable text, never as a raw key.

**What is never translated:** chess notation (moves, `+1.25`, `M3`, `1-0`), the names on the allow list of
`chesslens/no-ui-literals` (ChessLens, Stockfish, PGN, MP4, FEN, Elo) and user data from PGN (players,
events, openings).

**The lint rule** `chesslens/no-ui-literals` fails on words in JSX text, in text attributes (`aria-label`,
`title`, `placeholder`, `alt`…), in label properties of objects, and in `confirm()` and `alert()`. A string
that is not interface text (a CSS value, a key, notation) passes because it is not in those places. A
literal that must stay (sample notation, say) goes in a named constant with a comment.

**Choosing the language:** a choice stored on this device, then `?lang=ru` or `?lang=en` in the address
(stored, then removed from the address), then the browser's preferred languages, then English. The `EN | RU`
switch in both bars calls `useChooseLanguage()` (`components/layout/language.ts`): it switches and stores
the language, and for a signed-in user also saves it on the account (`User.language`). An account with a
saved language applies it when the session starts (`useAccountLanguage()`); a blank one leaves the device's
choice alone. A new account is created in the language of the page.

**Server text:** messages the server writes into `details` follow the request's `Accept-Language`. To add
one, wrap it in `gettext` (`_`) on the server, add its Russian line to `backend/locale/ru/LC_MESSAGES/django.po`
and run `uv run python tools/compile_messages.py`; `tests/test_translations.py` fails otherwise.

**Loading:** English is in the main bundle. Other languages are separate chunks fetched by
`loadMessages()`. `main.tsx` loads the reader's language before the first render; on a switch the interface
stays in the current language until the next one has arrived.

**Adding a language** means a new value in `LOCALES`, a loader in `catalogue.ts`, a collector like `ru.ts`,
message files, a type like `Russian<>` with that language's plural forms, and tests. ADR-0015 says when to
reconsider a library instead.

## 8. Environment and secrets

The browser app reads no configuration from the environment: the API is on the same origin, and every
setting that matters lives on the server. Vite would copy any `VITE_*` variable into the bundle, where
anyone can read it, so the build guards against it (`tooling/client-env-guard.ts`):

* only `frontend/.env*` files are read (`envDir`), and only the `VITE_` prefix exposes anything;
* a `VITE_*` name that is not on the allow list (empty today), or that looks like a secret (`KEY`, `TOKEN`,
  `SECRET`, `PASSWORD`, `DSN`…), fails the build, even if someone allow-lists it;
* after bundling, every emitted file is searched for the values of secret-looking variables from the
  environment and from the backend's `.env`; a match fails the build. Messages name the variable and the
  file, never the value.

A public setting the client really needs goes on the allow list in `vite.config.ts`, with a reason, in the
same change. API keys never belong in the frontend; the backend reads them ([environment.md](../environment.md)).

## 9. Server status

`components/layout/ServiceStatus.tsx`, under the header, reads `/api/health/ready/` (`lib/health.ts`). It
says nothing while the server is healthy or while the first check runs. Otherwise it lists what is missing:
the server itself, the database, Redis, the engine or FFmpeg, each with what it means for the reader. It
checks every minute while healthy, every 20 seconds otherwise, and when the window regains focus. It is a
polite status region and blocks nothing.

## 10. Tests

* Vitest with jsdom. `src/test/setup.ts` cleans up after each test and loads Russian before any test file,
  so `createTranslator("ru")` and `<I18nProvider locale="ru">` work everywhere. Tooling tests run in Node
  (`// @vitest-environment node`).
* Component tests render through the real provider and the real catalogue. Assert the text a reader sees.
* The catalogue tests check, message by message, that both languages have the same keys, placeholders and
  tags, that every Russian plural form shows `{count}`, and that nothing is left untranslated
  (`SAME_IN_BOTH` lists the deliberate exceptions).
* Playwright runs with `locale: "en-GB"` so the English journey is the same on any machine.
