# ADR-0017 — Application shell, navigation and the interface language on the account

**Status:** accepted · 2026-12-31 (roadmap Day 11). It builds the shell that
[ADR-0011](0011-core-screen-layouts.md) and [SCREEN_MAP §2](../design/SCREEN_MAP.md) describe, and the
language choice of [ADR-0009](0009-interface-languages.md) §2. It closes the first part of the server-text
item that [ADR-0015](0015-frontend-foundation-and-i18n.md) left for Day 11.

## Context
Each screen drew its own frame. The signed-in header was one row of links that Day 10 had trimmed so it no
longer overflowed tablets (UI-1), but phones had no navigation of their own, the English landing header still
overflowed by 5 px at 320 px (UI-1b), and the landing, the share page and the gallery each had a header of
their own. There was no account menu, no language switch (a choice could only be made with `?lang=`), no
notices for actions whose result is not visible where the person is, and no page titles: the window always
said "ChessLens". A route change left the focus on the link that was used, so a screen-reader user heard
nothing. The account had no language, although ADR-0009 puts it there.

Day 11 asks for responsive navigation, an account menu, a top-bar strategy, page containers, breadcrumbs
where they help, global notifications and route-level loading states, without an admin-template look; the
acceptance is navigation by keyboard and touch, and no jump or overflow on a phone.

## Decision
1. **Two layout routes.** `AppShell` frames the signed-in screens and `PublicShell` the public ones (landing,
   sign-in and recovery, share pages, the gallery, "not found"). A root route above both sets the window
   title, moves focus and restores scroll (point 7). The landing, share page and gallery lose their own
   headers. `RequireAuth` sits inside the shell's `<main>`, so the frame is drawn before the session check
   ends and nothing moves when it does.
2. **CSS decides which bar is shown, not JavaScript.** From 768 px a 56 px top bar holds the mark, the four
   sections (Games, Import, Insights, Videos), the language switch and the account menu. Below 768 px the
   sections move to a 64 px bottom tab bar with icons and labels. Both navigations are in the document and
   one is `display: none` at any width, so the first paint is already right and a resize or a rotation cannot
   flash the other layout. The current section has `aria-current="page"` and, in the top bar, a 2 px accent
   underline; a game and its video belong to Games.
3. **A studio bar on phones.** Below 640 px the Analysis Studio and the Video Studio replace the top bar and
   the tab bar with a 48 px bar: back, the game's title, and "More". A page registers it with
   `useStudioBar(config)`; the shell draws it. "More" holds the page's actions (share, video, flip, settings)
   and the language. The replay controls take the bottom edge. A CSS variable, `--shell-bottom`, tells fixed
   elements such as notices how much of the bottom edge is taken.
4. **The language switch is everywhere, and the account remembers it.** `EN | RU` is in both bars at every
   width and in "More" on studio screens. `User.language` is `en`, `ru` or blank; blank means the device
   decides (stored choice, then the browser). Switching while signed in saves it with `PATCH /api/auth/me/`;
   if that fails the interface keeps the new language and a notice says it was not saved. A new account
   starts in the language it was created in. When a session starts with a saved language that differs from
   the device's, the interface follows the account, once per change of the saved value, so a switch on this
   device is not undone by a stale response.
5. **The server answers in the request's language (I18N-1, first part).** Every API request sends
   `Accept-Language` with the language the page is shown in; Django's `LocaleMiddleware` activates it. Field
   messages in `details` then come translated: Django's and DRF's own (password rules, "This field is
   required.") from the translations those packages ship, ChessLens's ten from `backend/locale/ru`. The
   envelope's `message` stays English, as ADR-0009 §4 requires: DRF writes an exception's text when it is
   raised, so the exception handler reads the English default again for a non-English request. Django's
   `compilemessages` needs GNU gettext, which neither the development machine nor the image has; a
   120-line compiler of our own (`tools/compile_messages.py`) writes the `.mo` files, which are committed,
   and a test fails on a stale one, on a marked message missing from the catalogue and on a catalogue entry
   no code uses. Messages are worded so that no Russian plural forms are needed.
6. **An account menu, built on the menu primitive.** It shows the name and email, then Settings, the three
   Appearance choices and Sign out. The menu primitive gains radio items (`menuitemradio` with
   `aria-checked`), labelled groups with separators, and a header that becomes the menu's description. A
   failed sign-out still clears what the app holds about the session and says that the session may still
   be open.
7. **Titles, focus and scroll per route.** A route's `handle.title(t)` names the page; the window title is
   "{page} — ChessLens" in the interface language, and follows a language switch. On a change of path (not
   of the query or the hash, and not on the first load) focus moves to `<main id="main" tabindex="-1">`
   without scrolling, and React Router's `ScrollRestoration` puts the scroll back where it was or at the
   top. A skip link is the first focusable element of both shells.
8. **Notices for results that are not on screen.** One store, `notify(tone, message)`, and a `Toaster` with
   two live regions that exist before any notice (errors `role="alert"`, the rest `role="status"`), so the
   first one is announced. A notice leaves after 5 s (9 s for an error), waits while the pointer or focus is
   on it, can be dismissed, and appears at most three at a time with repeats merged. Used for deleting a
   game or a video, revoking a share link, a language that could not be saved and a failed sign-out. Form
   errors stay next to their fields.
9. **Loading per route.** Lazy pages show a spinner only after 200 ms, in a block that keeps its height, so a
   fast load shows nothing and a slow one does not shift the layout when it ends.
10. **Breadcrumbs only where a page is two levels deep:** a game (Games › players) and its video (Games ›
    players › Video studio), from 640 px. Long labels are cut with an ellipsis and keep the full text as a
    tooltip; the current page is not a link and has `aria-current="page"`. Below 640 px the studio bar's back
    button does this job.
11. **Containers that cannot be pushed wider than the screen.** Every page uses `Container` with a width that
    suits it. A measured sweep (below) found three causes of sideways scrolling and each was fixed at its
    source: the segmented control now lets a label wrap inside its segment instead of growing past its
    container; a grid without columns at a narrow width grows to its widest child, so those grids declare one
    column (`grid-cols-1`, which is `minmax(0, 1fr)`); and the public bar shows the mark without the wordmark
    below 640 px, as SCREEN_MAP §2 draws it.

The rejected alternatives: a hamburger drawer (it hides the sections behind a tap; ADR-0011 chose the tab bar),
rendering one bar from `matchMedia` (a flash of the wrong bar on load and on rotation), a toast library (one
more dependency for a hundred lines), and keeping the language on the device only (ADR-0009 puts it on the
account so later work, such as coach text and videos, can use it).

## Consequences
* A sweep over 9 signed-in and 5 public routes at 320, 360, 390, 640, 768, 1024 and 1440 px in English and
  Russian (196 measurements) found sideways scrolling in 19 (F-11-1), up to 72 px; after the fixes, 0. UI-1
  and UI-1b are closed. Day 34 still makes the Studio's own layout responsive and Day 49 audits every page.
* Sign-up showed nothing when Django refused a password, because the rules came back under
  `non_field_errors` and the form looked for `password` (F-11-2). They are now under the field.
* The entry chunk grows from 444.3 kB to 467.4 kB (141.0 → 148.0 kB gzip): the two shells, the notices, the
  menu additions and about 50 new messages. The gallery chunk shrinks from 27.3 to 24.7 kB.
* One migration (`users.0003_account_language`) with a check constraint; `/api/auth/me/` and
  `/api/auth/register/` gain `language`, and the contract describes the request language.
* Still English from the server: PGN parser issues in the import preview (Days 13–15), coach text
  (Days 38–39), motif descriptions and video text (Day 44).
