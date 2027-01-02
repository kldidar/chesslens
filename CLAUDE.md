# ChessLens — working notes for coding agents

Read these first, in order: `PROJECT_STATE.md` (current position and next task), `IMPLEMENTATION_PLAN.md`
(the 54-day roadmap and its status table) and the latest entry in `DAY_LOG.md`.

## Daily protocol
* Work on **one roadmap day** per request. Do not start the next day until today's acceptance criteria hold.
* Inspect the real code before changing it. Preserve working code and Git history.
* At the end of a day, update `PROJECT_STATE.md`, the status table in `IMPLEMENTATION_PLAN.md`,
  `DAY_LOG.md` and `CHANGELOG.md`.
* Write an ADR in `docs/adr/NNNN-*.md` for each significant decision. Numbering continues from the
  highest existing number.
* **Commits: 1 or 2 per roadmap day, never more than 3** without the owner's explicit approval (owner, 2027-01-02;
  rules in `docs/development.md`, "Commits and pull requests"). A commit is one finished unit: code, its tests, docs
  and configuration together, made after every relevant check has passed and the whole diff has been read. Never one
  per file, step, test, formatting pass or small correction. If a day needs a fourth, stop and say why.
* Commit subjects: `day-NN: type(scope): summary`, naming what was achieved. Stage explicit files. No empty commits, no
  force-push, no rewriting of pushed history, no deleting of commits or branches.
* Open a pull request for each day. Merge one only when the owner has approved that pull request.
* Never commit `.env`, keys, private PGNs, generated videos or engine binaries.
* Never weaken a test, a lint rule or a CI gate to get a green build.
* A new check goes into `scripts/check.sh`, never straight into the CI workflow
  (`tests/test_infrastructure.py` enforces it). pytest fails on any warning: fix its cause, or add a
  `filterwarnings` entry with the reason.
* Which Claude Code skill or plugin to use for what: `docs/TOOLING_USAGE_POLICY.md`. Project rules come first.

## Commands
```bash
scripts/setup.sh                              # first time: dependencies, .env, services, migrations
scripts/dev-services.sh start                 # Postgres :5433 + Redis :6380 (Docker, or .runtime/ if it has data)
scripts/dev.sh                                # Django, workers (beat inside) and Vite in one terminal
scripts/check.sh [backend|frontend]           # every check; CI runs this same script (ADR-0018)
cd frontend && npm run format                  # Prettier writes; the checks run format:check
cd frontend && npm run tokens                  # regenerate CSS, JS values, icons, video palette from tokens.json
docker compose up -d --build                  # full stack on :8000
cd frontend && E2E_BASE_URL=http://127.0.0.1:8000 npm run e2e
```

## Environment quirks
* Playwright's Chromium needs `LD_LIBRARY_PATH=<repo>/.runtime/root/usr/lib/x86_64-linux-gnu` on the
  WSL development machine.
* Stockfish versions differ: 17.1 locally and in Docker, 16 in CI, the oldest supported (ADR-0022). Tests
  assert outcomes, not exact centipawns. `manage.py check_engine` says why an engine does not work.
* `pip-audit` has one accepted, self-expiring exception (R-03). Use `tools/pip_audit_gate.py`, not
  bare `pip-audit`.

## Rules that are easy to break
* A model change needs its migration and a regenerated schema diagram
  (`cd backend && uv run python tools/schema_diagram.py --write`); `tests/test_schema.py` fails otherwise.
  Rules for constraints, indexes, copied values and ownership are in `docs/database/SCHEMA.md` (ADR-0014).
* Never invent engine results or player statistics. Never label an AI explanation "engine-verified" unless
  the validator passed it.
* The browser bundle must stay permissively licensed; the build enforces this. Licence changes go in
  `docs/licensing.md`.
* An API change (a route, its methods, or a new error code) must also update `docs/api/API_CONTRACT.md`.
  `tests/test_api_contract.py` enforces this. Screens and flows are described in
  `docs/product/USER_FLOWS.md`.
* API credentials come only from environment variables. Owner-scoped querysets everywhere: other users'
  objects return 404. Fetch a private object with `apps.common.permissions.owned_or_404`;
  `tests/test_access_control.py` checks every route listed in the API contract's index, so a new route needs
  its access level (`public` or `owner`) there.
* Design work follows `PRODUCT.md`, `docs/design/DESIGN_DIRECTION.md` and `docs/design/DESIGN_SYSTEM.md`.
  Every value comes from `docs/design/tokens.json`; after changing it run `npm run tokens` and commit the
  generated files (a drift test fails otherwise). Its contrast and colour-vision checks run in `npm test`
  (`tooling/design-tokens.test.ts`). Change a threshold only with a recorded reason. Tailwind's default
  palette, type sizes, radii and shadows do not exist here; use the roles (`bg-surface`, `text-secondary`,
  `text-label`…), which `tooling/design-system.test.ts` enforces. `cn()` does not merge conflicting classes:
  never pass a class for a property the component already sets. New components go in
  `frontend/src/components/ui/` and in the `/design` gallery.
* Release 1 ships in English and Russian (ADR-0009, ADR-0015). Interface text lives only in
  `frontend/src/i18n/messages/<area>.ts` and `messages/ru/<area>.ts`, used through `useI18n()`;
  `chesslens/no-ui-literals` fails the lint on a hard-coded string. Show API errors with `errorText()`, never
  `error.message`. Numbers and dates go through `fmt`; evaluations keep a decimal point. How-to:
  `docs/frontend/FOUNDATION.md` §7. A message the server writes into `details` is wrapped in `gettext`, gets
  its Russian line in `backend/locale/ru/LC_MESSAGES/django.po`, and `uv run python tools/compile_messages.py`
  rewrites the committed `.mo`; `tests/test_translations.py` fails otherwise. The envelope's `message` stays
  English.
* The shell is in `frontend/src/components/layout/` (ADR-0017): a page names itself with a route `handle`
  title, a studio page sets its phone bar with `useStudioBar`, and a result that happens out of view is
  reported with `notify()`, never with a hand-made banner.
* The browser bundle gets no `VITE_*` variables: the build fails on one that is not allow-listed or looks
  secret, and on a secret value found in the bundle (`frontend/tooling/client-env-guard.ts`).
* Screens are built to `docs/design/SCREEN_MAP.md` (layout per breakpoint) and
  `docs/design/INTERACTION_SPEC.md` (keyboard, focus, panels, motion, states). Letter shortcuts test
  `event.code`, not `event.key`, so they work with a Russian keyboard layout. Re-render the prototypes with
  `node docs/design/tools/render-screens.mjs` when a layout rule changes; it fails on sideways scrolling.
