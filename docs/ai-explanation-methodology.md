# AI coach — explanation methodology

The coach turns verified engine results into plain-language explanations. It never acts as a chess
engine: Stockfish and python-chess remain the source of truth for positions, legal moves and
evaluations.

## Which moves are explained

Inaccuracies, mistakes and blunders, plus any move flagged `missed_mate`, `missed_opportunity` or
`allowed_mate` (see `chess-evaluation-methodology.md`). The batch endpoint explains mistakes,
blunders and those flags — up to 40 per run, ordered by ply.

## Input: engine facts only (`apps/ai_coach/context.py`)

For each move, `build_move_context` gathers:

| Fact | Source |
|---|---|
| FEN before the move, side to move, move number | stored analysis positions / python-chess |
| Played move, engine best move (SAN) | `MoveAnalysis` |
| Evaluation before / after (White-relative) and winning chances | `MoveAnalysis` |
| MultiPV lines from the position before the move (≤10 plies each) | `PrincipalVariation` |
| Opponent's best line after the played move | `PrincipalVariation` of the next position |
| Material before / after | python-chess counting (1/3/3/5/9) |
| Classification, flags, phase | analysis pipeline |
| Tactical annotations, each with its confidence | `TacticalAnnotation` |

Player names, ratings, PGN headers and user data are **never** sent to a provider. The facts are
hashed (`facts_hash`); a stored explanation is reused only for identical facts, the current
prompt/template version and the current AI setup (an engine fallback written because no provider
was configured is rebuilt once one is).

## Output schema (`apps/ai_coach/schemas.py`)

`headline`, `what_happened`, `why_mistake`, `what_to_play`, `overlooked`, `how_to_improve`,
`recommended_move`, `cited_lines[{origin, moves}]`. Providers must return exactly this schema
(Anthropic structured outputs / OpenAI `json_schema`; Pydantic validates it again).

`difficulty` (Beginner / Intermediate / Advanced — how hard the idea was to spot) and
`difficulty_reason` are **computed by ChessLens from the engine lines**, not by the LLM:

* Beginner — mate in ≤2 allowed, mate in 1 missed, or material lost on the very next move;
* Intermediate — a short tactical sequence or a confirmed motif;
* Advanced — long forcing refutations, or no material change at all (positional loss).

The reader's chosen explanation level (beginner / intermediate / advanced) changes the wording and
line length, independently of the difficulty.

## Verification (`apps/ai_coach/validation.py`)

Every draft, from the LLM or from the deterministic templates, goes through `validate_draft`:

1. **Moves in prose** — piece moves, captures, castling, promotions and numbered pawn moves
   (`12. e4`) must appear in the played move, the best move, an engine line or an annotation.
   Bare squares ("the e4 square") are not treated as moves.
2. **Recommended move** — must equal the engine's best move.
3. **Cited lines** — replayed move by move with python-chess from the correct position (illegal →
   rejected) and must be a prefix of an engine line. A "before" line may also be the played move
   followed by the opponent's best line.
4. **Numbers** — signed evaluations (`+1.40`, tolerance 0.15), mate distances (`mate in 3`, `M3`)
   and winning-chance percentages (tolerance 2.5 points) must match the engine data.
5. **Shape** — no empty sections; length limits.

If an LLM draft fails, the specific issues are fed back and the model gets another attempt
(`AI_MAX_ATTEMPTS`, default 2). If it still fails, or the provider errors, refuses, times out or is
not configured, the **deterministic explainer** is used instead and the reason is stored and shown.

`engine_checked` is `true` only when the stored text passed every check. The UI wording is precise:
"Every move, line and number quoted here was checked against the Stockfish analysis", plus — for AI
text — "the wording is AI-written; general advice is not engine-proven". Qualitative statements
cannot be proven mechanically; the prompt forbids unsupported claims, and heuristic annotations
must be presented as likely ideas, not certainties.

## Deterministic explainer (`apps/ai_coach/deterministic.py`)

Template-based text assembled only from the facts above: evaluation change, the mate or material
swing along the opponent's line (replayed with python-chess), the strongest annotation (heuristic
ones are labelled as such), the engine's preferred line, and a lesson chosen by motif or game
phase for the selected level. The app is fully usable with `AI_PROVIDER=none`. Every
deterministic output is run through the same validator; the test suite checks this for every
explainable move of two real games at all three levels. Bump `TEMPLATE_VERSION` when the wording
changes so stored texts are rebuilt.

## Providers (`apps/ai_coach/providers/`)

| `AI_PROVIDER` | Implementation | Credentials |
|---|---|---|
| `none` (default) | deterministic only | — |
| `anthropic` | official Anthropic SDK, `beta.messages.parse` with the Pydantic schema, adaptive thinking, `AI_EFFORT` (default `medium`), server-side refusal fallback on models that support it; default model `claude-opus-5-5` | `ANTHROPIC_API_KEY` |
| `openai` | any OpenAI-compatible `/chat/completions` endpoint via HTTP with a strict `json_schema` response format | `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AI_MODEL` |

Keys are read from the environment only, never logged and never returned by the API
(`GET /api/coach/status/` reports provider, model and whether it is configured). Provider errors
are mapped to stable codes (`provider_auth`, `provider_rate_limited`, `provider_timeout`,
`provider_refused`, `provider_truncated`, `provider_invalid_output`, …); retryable ones are retried
within the attempt budget.

## Jobs

Without a provider, explanations are generated synchronously (they take milliseconds). With a
provider, `POST` queues a Celery task on the `ai` queue and the UI polls. A job that is still
queued/running after its time limit (for example, no worker consumes the `ai` queue) is replaced by
the deterministic explanation with reason `ai_stalled`.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/coach/status/` | provider status, no secrets |
| GET | `/api/analyses/{run}/moves/{ply}/explanation/?level=` | 404 `not_generated` if none yet |
| POST | `/api/analyses/{run}/moves/{ply}/explanation/` | `{level?, force?}`; 409 `not_explainable` / `analysis_not_ready`; throttle scope `ai` |
| GET / POST | `/api/analyses/{run}/explanations/` | list / batch-generate for a level |

All endpoints are restricted to the owner of the game (others get 404). `level` defaults to the
user's saved explanation level.

## Limitations

* The live Anthropic and OpenAI-compatible calls are covered by tests against mocked clients and
  transports; without an API key in this environment, no live provider call has been made.
* Statements about plans or piece quality are not machine-verifiable; they are constrained by the
  prompt, not proven.
