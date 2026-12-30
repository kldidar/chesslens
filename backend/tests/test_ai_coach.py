"""AI coach: validation against engine facts, deterministic fallback, providers and API (marker: engine)."""

from __future__ import annotations

import json
from datetime import timedelta
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from django.test import override_settings
from django.utils import timezone

from apps.ai_coach import services
from apps.ai_coach.context import MoveContext, build_move_context
from apps.ai_coach.deterministic import explain
from apps.ai_coach.models import CoachExplanation
from apps.ai_coach.providers import ProviderError, provider_status
from apps.ai_coach.providers.anthropic_provider import AnthropicProvider
from apps.ai_coach.providers.openai_compat import OpenAICompatibleProvider
from apps.ai_coach.schemas import CitedLine, CoachDraft
from apps.ai_coach.validation import extract_moves, normalize_san, supported_moves, validate_draft
from apps.chess_analysis.models import AnalysisRun, MoveAnalysis
from apps.chess_analysis.services import AnalysisExecutor, AnalysisService
from apps.common.models import JobStatus
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from tests import pgn_fixtures as fx

pytestmark = [pytest.mark.engine, pytest.mark.django_db]
FAST = "quick:depth=10,multipv=2"
LEVELS = ("beginner", "intermediate", "advanced")


@pytest.fixture(autouse=True)
def _no_broker(monkeypatch: Any) -> list[Any]:
    queued: list[Any] = []
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", lambda run: None)
    monkeypatch.setattr("apps.ai_coach.services.enqueue", queued.append)
    return queued


def analyse(user: Any, pgn: str = fx.SHILLING_TRAP) -> AnalysisRun:
    game = create_game_from_parsed(user, parse_pgn(pgn, max_games=1, max_plies=600).games[0])
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.COMPLETED
    return run


def worst_move(run: AnalysisRun) -> MoveAnalysis:
    move = MoveAnalysis.objects.filter(run=run).order_by("-win_loss").first()
    assert move is not None and move.classification in ("mistake", "blunder")
    return move


def grounded_draft(ctx: MoveContext) -> CoachDraft:
    """A draft that only uses engine facts — what a well-behaved LLM would return."""
    best = ctx.principal_best_line
    assert best is not None and ctx.best_san
    reply = ctx.reply_line.san[:3] if ctx.reply_line else []
    return CoachDraft(
        headline=f"{ctx.best_san} was the move",
        what_happened=f"{ctx.mover_name} played {ctx.played_san} and the evaluation changed to "
        f"{ctx.eval_after.format()}.",
        why_mistake=f"After {ctx.played_san}, the opponent's best line starts with {reply[0]}." if reply
        else "The engine prefers another move.",
        what_to_play=f"{ctx.best_san} was the engine's choice.",
        overlooked="The opponent's forcing reply.",
        how_to_improve="Check forcing moves before you commit.",
        recommended_move=ctx.best_san,
        cited_lines=[CitedLine(origin="before", moves=best.san[:3])]
        + ([CitedLine(origin="after", moves=reply)] if reply else []),
    )


class FakeProvider:
    name = "fake"
    model = "fake-1"

    def __init__(self, drafts: list[Any]) -> None:
        self.drafts = drafts
        self.prompts: list[str] = []

    def generate(self, system: str, prompt: str) -> CoachDraft:
        self.prompts.append(prompt)
        item = self.drafts.pop(0)
        if isinstance(item, Exception):
            raise item
        return item  # type: ignore[no-any-return]


# -- validator --------------------------------------------------------------------------------------
def test_extract_moves_ignores_bare_squares() -> None:
    text = "Nf3 and exd5 hit the e4 square; 12. e4 or 12... e5, O-O-O, then g8=Q+ and Qxf7#."
    assert extract_moves(text) == ["Nf3", "Qxf7#", "exd5", "g8=Q+", "O-O-O", "e4", "e5"]


def test_grounded_draft_passes(user: Any) -> None:
    ctx = build_move_context(worst_move(analyse(user)))
    report = validate_draft(grounded_draft(ctx), ctx)
    assert report.ok, report.issues
    assert report.lines_checked >= 1 and report.moves_checked


def test_validator_rejects_invented_content(user: Any) -> None:
    ctx = build_move_context(worst_move(analyse(user)))
    draft = grounded_draft(ctx)
    bad = draft.model_copy(update={
        "why_mistake": "It allows Qh4 and Black wins after Bb5 with mate in 7, so the eval is +9.99.",
        "recommended_move": "Kh1",
        "cited_lines": [CitedLine(origin="before", moves=["Ke2", "Ke7"]),  # legal-looking but not engine
                        CitedLine(origin="after", moves=["Qxh8"])],  # illegal
    })
    report = validate_draft(bad, ctx)
    codes = {issue["code"] for issue in report.issues}
    assert not report.ok
    assert {"wrong_recommended_move", "unsupported_mate", "unsupported_evaluation", "illegal_move"} <= codes
    assert codes & {"unsupported_move", "unsupported_line", "illegal_move"}


def test_deterministic_explanations_pass_their_own_validation(user: Any) -> None:
    for pgn in (fx.SHILLING_TRAP, fx.OPERA_GAME):
        run = analyse(user, pgn)
        moves = [m for m in MoveAnalysis.objects.filter(run=run).prefetch_related("annotations")
                 if build_move_context(m).is_explainable]
        assert moves
        for move in moves:
            ctx = build_move_context(move)
            for level in LEVELS:
                content = explain(ctx, level)  # type: ignore[arg-type]
                report = validate_draft(content, ctx)
                assert report.ok, (move.ply, level, report.issues, content.model_dump())
                assert content.recommended_move == (ctx.best_san or ctx.played_san)
                assert content.difficulty in ("Beginner", "Intermediate", "Advanced")


def test_prompt_contains_engine_facts_but_no_player_names(user: Any) -> None:
    from apps.ai_coach.prompts import user_prompt

    ctx = build_move_context(worst_move(analyse(user)))
    prompt = user_prompt(ctx, "beginner")
    assert ctx.fen_before in prompt and ctx.played_san in prompt
    assert "Alice" not in prompt and "Bob" not in prompt and "1450" not in prompt


# -- orchestration -----------------------------------------------------------------------------------
# Plausible-looking moves; which of them appear in the engine lines depends on the Stockfish version.
_INVENTED_CANDIDATES = ("Ke2", "Ke7", "Kd2", "Kd7", "Na3", "Na6", "Rh3", "Rh6", "Qb3", "Qb6", "a4", "h5")


def invented_moves(ctx: MoveContext, count: int) -> list[str]:
    """Moves that are guaranteed *not* to be supported by this position's engine facts."""
    allowed = supported_moves(ctx) | {normalize_san(ctx.best_san or "")}
    picked = [m for m in _INVENTED_CANDIDATES if m not in allowed][:count]
    assert len(picked) == count, "every candidate appears in the engine lines; extend the list"
    return picked


def _explanation(user: Any, level: str = "intermediate") -> CoachExplanation:
    move = worst_move(analyse(user))
    return CoachExplanation.objects.create(move=move, level=level, prompt_version="x", facts_hash="x")


def test_invalid_ai_draft_is_regenerated_with_feedback(user: Any, monkeypatch: Any) -> None:
    explanation = _explanation(user)
    ctx = build_move_context(explanation.move)
    first, second = invented_moves(ctx, 2)
    invented = grounded_draft(ctx).model_copy(update={"what_to_play": f"Play {first} and {second} instead."})
    provider = FakeProvider([invented, grounded_draft(ctx)])
    monkeypatch.setattr(services, "get_provider", lambda: provider)
    with override_settings(AI_MAX_ATTEMPTS=2):
        services.generate(explanation)
    explanation.refresh_from_db()
    assert explanation.source == "ai" and explanation.engine_checked
    assert explanation.attempts == 2 and explanation.fallback_reason == ""
    assert "rejected by the verification step" in provider.prompts[1]
    payload = services.explanation_payload(explanation)
    assert payload["checks"]["rejected_drafts"] == 1
    assert payload["content"]["difficulty"] in ("Beginner", "Intermediate", "Advanced")


def test_repeatedly_invalid_ai_falls_back_to_engine(user: Any, monkeypatch: Any) -> None:
    explanation = _explanation(user)
    ctx = build_move_context(explanation.move)
    invented = grounded_draft(ctx).model_copy(update={"recommended_move": invented_moves(ctx, 1)[0]})
    monkeypatch.setattr(services, "get_provider", lambda: FakeProvider([invented, invented]))
    with override_settings(AI_MAX_ATTEMPTS=2):
        services.generate(explanation)
    explanation.refresh_from_db()
    assert explanation.source == "engine" and explanation.fallback_reason == "ai_validation_failed"
    assert explanation.engine_checked and explanation.content is not None


def test_provider_failure_falls_back(user: Any, monkeypatch: Any) -> None:
    explanation = _explanation(user)
    error = ProviderError("provider_auth", "bad key")
    monkeypatch.setattr(services, "get_provider", lambda: FakeProvider([error]))
    services.generate(explanation)
    explanation.refresh_from_db()
    assert explanation.source == "engine" and explanation.fallback_reason == "provider_auth"
    assert services.explanation_payload(explanation)["fallback_message"]


def test_retryable_provider_error_is_retried(user: Any, monkeypatch: Any) -> None:
    explanation = _explanation(user)
    ctx = build_move_context(explanation.move)
    provider = FakeProvider([ProviderError("provider_timeout", "slow", retryable=True), grounded_draft(ctx)])
    monkeypatch.setattr(services, "get_provider", lambda: provider)
    with override_settings(AI_MAX_ATTEMPTS=2):
        services.generate(explanation)
    explanation.refresh_from_db()
    assert explanation.source == "ai" and explanation.attempts == 2


# -- providers ---------------------------------------------------------------------------------------
def _draft() -> CoachDraft:
    return CoachDraft(headline="h", what_happened="a", why_mistake="b", what_to_play="c", overlooked="d",
                      how_to_improve="e", recommended_move="Nf3", cited_lines=[])


def test_anthropic_provider_request_shape_and_stop_reasons() -> None:
    calls: list[dict[str, Any]] = []

    def parse(**kwargs: Any) -> Any:
        calls.append(kwargs)
        return SimpleNamespace(stop_reason=parse.stop_reason, parsed_output=_draft())

    parse.stop_reason = "end_turn"  # type: ignore[attr-defined]
    client = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(parse=parse)))
    provider = AnthropicProvider(model="claude-opus-5-5", client=client)  # type: ignore[arg-type]
    assert provider.generate("system", "prompt").recommended_move == "Nf3"
    sent = calls[0]
    assert sent["model"] == "claude-opus-5-5" and sent["output_format"] is CoachDraft
    assert sent["thinking"] == {"type": "adaptive"} and sent["fallbacks"] == "default"
    assert "budget_tokens" not in json.dumps(sent, default=str)

    parse.stop_reason = "refusal"  # type: ignore[attr-defined]
    with pytest.raises(ProviderError) as refused:
        provider.generate("system", "prompt")
    assert refused.value.code == "provider_refused"

    other = AnthropicProvider(model="claude-haiku-4-5", client=client)  # type: ignore[arg-type]
    parse.stop_reason = "end_turn"  # type: ignore[attr-defined]
    other.generate("s", "p")
    from anthropic import Omit

    assert isinstance(calls[-1]["fallbacks"], Omit) and isinstance(calls[-1]["betas"], Omit)


@override_settings(OPENAI_API_KEY="test-key", OPENAI_BASE_URL="https://llm.invalid/v1")
def test_openai_compatible_provider() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        content = json.dumps(_draft().model_dump())
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": content}}]})

    provider = OpenAICompatibleProvider(model="m", transport=httpx.MockTransport(handler))
    assert provider.generate("s", "p").headline == "h"
    assert seen[0].headers["Authorization"] == "Bearer test-key"
    assert json.loads(seen[0].content)["response_format"]["type"] == "json_schema"

    denied = OpenAICompatibleProvider(model="m", transport=httpx.MockTransport(lambda r: httpx.Response(401)))
    with pytest.raises(ProviderError) as exc:
        denied.generate("s", "p")
    assert exc.value.code == "provider_auth"


def test_provider_status_never_exposes_keys() -> None:
    with override_settings(AI_PROVIDER="anthropic", ANTHROPIC_API_KEY="sk-secret-value", AI_MODEL=""):
        status = provider_status().to_dict()
    assert status["configured"] is True and status["model"] == "claude-opus-5-5"
    assert "sk-secret-value" not in json.dumps(status)
    with override_settings(AI_PROVIDER="anthropic", ANTHROPIC_API_KEY=""):
        assert provider_status().configured is False


# -- API ---------------------------------------------------------------------------------------------
def url(run: AnalysisRun, ply: int) -> str:
    return f"/api/analyses/{run.id}/moves/{ply}/explanation/"


@override_settings(AI_PROVIDER="none")
def test_api_without_ai_key_returns_engine_explanation(user: Any, auth_client: Any, other_user: Any) -> None:
    run = analyse(user)
    move = worst_move(run)
    assert auth_client.get("/api/coach/status/").json()["configured"] is False

    missing = auth_client.get(url(run, move.ply), {"level": "beginner"})
    assert missing.status_code == 404 and missing.json()["error"]["code"] == "not_generated"

    created = auth_client.post(url(run, move.ply), {"level": "beginner"}, format="json")
    assert created.status_code == 201, created.json()
    body = created.json()
    assert body["status"] == "completed" and body["source"] == "engine" and body["engine_checked"] is True
    assert body["fallback_reason"] == "ai_not_configured"
    assert set(body["content"]) >= {"what_happened", "why_mistake", "what_to_play", "overlooked",
                                    "how_to_improve", "difficulty"}

    again = auth_client.post(url(run, move.ply), {"level": "beginner"}, format="json")
    assert again.status_code == 200 and again.json()["id"] == body["id"]
    assert auth_client.get(url(run, move.ply), {"level": "beginner"}).json()["id"] == body["id"]
    assert len(auth_client.get(f"/api/analyses/{run.id}/explanations/", {"level": "beginner"}).json()) == 1

    best_move = MoveAnalysis.objects.filter(run=run, classification="best").first()
    if best_move is not None:
        rejected = auth_client.post(url(run, best_move.ply), {"level": "beginner"}, format="json")
        assert rejected.status_code == 409 and rejected.json()["error"]["code"] == "not_explainable"
    assert auth_client.post(url(run, move.ply), {"level": "expert"}, format="json").status_code == 400

    from rest_framework.test import APIClient

    intruder = APIClient()
    intruder.force_authenticate(user=other_user)
    assert intruder.get(url(run, move.ply)).status_code == 404
    assert intruder.post(url(run, move.ply), {}, format="json").status_code == 404


@override_settings(AI_PROVIDER="anthropic", ANTHROPIC_API_KEY="test-key")
def test_api_with_provider_queues_then_completes(
    user: Any, auth_client: Any, monkeypatch: Any, _no_broker: list[Any], django_capture_on_commit_callbacks: Any
) -> None:
    run = analyse(user)
    move = worst_move(run)
    ctx = build_move_context(move)
    monkeypatch.setattr(services, "get_provider", lambda: FakeProvider([grounded_draft(ctx)]))
    with django_capture_on_commit_callbacks(execute=True):
        response = auth_client.post(url(run, move.ply), {}, format="json")  # level defaults to user's setting
    assert response.status_code == 201 and response.json()["status"] == "queued"
    assert len(_no_broker) == 1
    services.execute(str(_no_broker[0].id))
    body = auth_client.get(url(run, move.ply)).json()
    assert body["status"] == "completed" and body["source"] == "ai" and body["level"] == user.explanation_level


@override_settings(AI_PROVIDER="anthropic", ANTHROPIC_API_KEY="test-key")
def test_stalled_job_recovers_with_engine_explanation(user: Any, auth_client: Any) -> None:
    run = analyse(user)
    move = worst_move(run)
    auth_client.post(url(run, move.ply), {"level": "advanced"}, format="json")
    CoachExplanation.objects.filter(move=move).update(updated_at=timezone.now() - timedelta(hours=2))
    body = auth_client.get(url(run, move.ply), {"level": "advanced"}).json()
    assert body["status"] == "completed" and body["fallback_reason"] == "ai_stalled"


@override_settings(AI_PROVIDER="none")
def test_batch_explains_mistakes_and_blunders(user: Any, auth_client: Any) -> None:
    run = analyse(user, fx.OPERA_GAME)
    response = auth_client.post(f"/api/analyses/{run.id}/explanations/", {"level": "advanced"}, format="json")
    assert response.status_code == 202
    items = response.json()
    assert all(item["status"] == "completed" for item in items)
    plies = [item["ply"] for item in items]
    assert plies == sorted(plies)


def test_engine_text_is_upgraded_once_ai_is_configured(user: Any, auth_client: Any) -> None:
    run = analyse(user)
    move = worst_move(run)
    with override_settings(AI_PROVIDER="none"):
        first = auth_client.post(url(run, move.ply), {"level": "beginner"}, format="json").json()
        assert first["source"] == "engine"
        assert auth_client.post(url(run, move.ply), {"level": "beginner"}, format="json").status_code == 200
    with override_settings(AI_PROVIDER="anthropic", ANTHROPIC_API_KEY="test-key"):
        upgraded = auth_client.post(url(run, move.ply), {"level": "beginner"}, format="json")
    assert upgraded.status_code == 201 and upgraded.json()["status"] == "queued"
    assert upgraded.json()["id"] == first["id"]
    # While it is redone, the earlier engine text is not presented as this job's checked result (Day 08).
    assert first["engine_checked"] is True
    assert upgraded.json()["content"] is None and upgraded.json()["engine_checked"] is False
    assert upgraded.json()["source"] is None
