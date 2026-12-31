# Public game sharing

ChessLens games are **private by default**. Nothing becomes public until the owner explicitly creates a link
from a game's **Share** button. Every link can be turned off at any time, either from the game page or from
**Settings → Public links**.

Code: `backend/apps/sharing/`; UI: `frontend/src/components/sharing/`, `frontend/src/pages/PublicGame.tsx`.

## What a link shows

The public page `/s/<token>` is read-only and needs no account. It shows:

* the game: moves, result, opening, date and, unless hidden, the players' names, ratings, event, site and round;
* the **analysis run the owner chose**. The link is pinned to that run; re-analysing the game does not change it;
* coach explanations **already saved** for that run. Each keeps its verification note. A visitor cannot
  generate new explanations or start engine work, so a link never spends the owner's AI or engine budget;
* optionally, one finished video of that run.

The public API response is built from an **allow-list** of fields. It never contains:

* the owner's identity (email, display name, player aliases);
* raw PGN text or PGN headers;
* the owner's comments and NAGs on the moves, or the comment before the first move;
* internal ids of the game, the run or the video;
* which side the owner played;
* storage paths;
* any other game.

The server says nothing about whether the owner has an AI provider configured.

## Hiding names

**Hide player names** replaces the names with "White" and "Black" and removes the ratings. It also blanks
*event*, *site* and *round*, because those often identify the players (a lichess or chess.com game URL, or a
club tournament name). Video frames show the players' names, so the server **refuses** to attach a video to a
link that hides them. AI explanations never contain names: the prompt facts exclude them, see
`ai-explanation-methodology.md`.

## Tokens, expiry and revocation

* A token is `secrets.token_urlsafe(18)`: 144 random bits, so links cannot be guessed or enumerated.
* Expiry is optional: 1, 7 or 30 days, or until turned off.
* **Turning a link off deletes it.** Public responses are sent with `Cache-Control: private, no-store`, so
  revocation takes effect at once.
* Unknown, expired and revoked tokens all get the same 404 response, which reveals nothing about which case
  applies.
* Deleting the game or its analysis run deletes its links. If an attached video expires, the page simply
  shows no video.
* Each user can have at most 100 links.

## Abuse and privacy controls

* `GET /api/public/shares/<token>/` is throttled per IP (`THROTTLE_PUBLIC_SHARE`, default `120/min`) and reads
  no session.
* Public pages send `X-Robots-Tag: noindex, nofollow` and a `robots` meta tag, so search engines are asked
  not to index unlisted links.
* `Referrer-Policy: same-origin` keeps the token out of the `Referer` header sent to other sites.
* The owner sees a view count and the time of the last view, but nothing about who viewed the page.

## API

| Method | Path | Who |
|---|---|---|
| GET | `/api/shares/?game=<id>` | owner: their links (optionally for one game) |
| POST | `/api/shares/` `{game_id, run_id?, video_id?, hide_names, expires_in_days: 1\|7\|30\|null}` | owner |
| DELETE | `/api/shares/<id>/` | owner: turn the link off |
| GET | `/api/public/shares/<token>/` | anyone with the link |
| GET | `/api/public/shares/<token>/video/` | anyone with the link (supports byte ranges) |
