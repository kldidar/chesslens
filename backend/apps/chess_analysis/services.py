"""Analysis use-cases: start/cancel runs (web tier) and execute them (worker tier)."""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Any

import chess
from celery.exceptions import SoftTimeLimitExceeded
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common.exceptions import DomainError
from apps.common.models import ACTIVE_JOB_STATUSES, FINAL_JOB_STATUSES, JobStatus
from apps.games.models import Game

from .domain.classification import (
    EngineLine,
    Flag,
    MoveVerdict,
    PositionEval,
    Thresholds,
    classify_move,
    summarize,
)
from .domain.evaluation import Evaluation, color_name, terminal_evaluation
from .domain.tactics import detect_tactics
from .engine import EngineUnavailableError, SearchLimits, StockfishEngine, get_engine
from .models import (
    AnalysisRun,
    MoveAnalysis,
    PositionAnalysis,
    PositionEvaluation,
    PrincipalVariation,
    TacticalAnnotation,
)
from .presets import build_run_config, engine_cache_key, get_presets, probe_cache_key, probe_config, stable_hash

logger = logging.getLogger(__name__)
MAX_PV_PLIES = 12


# --------------------------------------------------------------------------------------------
# Board reconstruction & (de)serialisation helpers
# --------------------------------------------------------------------------------------------
def build_boards(game: Game) -> list[chess.Board]:
    """Boards for positions 0..N, each with its full move stack (needed for repetition rules)."""
    board = chess.Board(game.initial_fen)
    boards = [board.copy()]
    for move in game.moves.order_by("ply"):
        parsed = chess.Move.from_uci(move.uci)
        if not board.is_legal(parsed):  # stored games are validated on import; defence in depth
            raise DomainError(f"Stored move {move.san} at ply {move.ply} is illegal.", code="corrupt_game")
        board.push(parsed)
        boards.append(board.copy())
    return boards


def lines_to_json(lines: list[EngineLine]) -> list[dict[str, Any]]:
    return [{**line.eval.to_dict(), "pv": list(line.pv), "depth": line.depth} for line in lines]


def lines_from_json(data: list[dict[str, Any]]) -> list[EngineLine]:
    return [EngineLine(eval=Evaluation.from_dict(d), pv=tuple(d["pv"]), depth=d.get("depth")) for d in data]


def pv_to_san(
    board: chess.Board, pv: tuple[str, ...] | list[str], limit: int = MAX_PV_PLIES
) -> tuple[list[str], list[str]]:
    """Convert a UCI line to SAN, stopping at the first move that is not legal."""
    probe = board.copy()
    uci_out: list[str] = []
    san_out: list[str] = []
    for uci in list(pv)[:limit]:
        try:
            move = chess.Move.from_uci(uci)
        except ValueError:
            break
        if not probe.is_legal(move):
            break
        san_out.append(probe.san(move))
        uci_out.append(uci)
        probe.push(move)
    return uci_out, san_out


def position_eval_from_model(position: PositionAnalysis) -> PositionEval:
    lines = tuple(
        EngineLine(eval=pv.evaluation, pv=tuple(pv.moves_uci), depth=pv.depth) for pv in position.lines.all()
    )
    return PositionEval(eval=position.evaluation, lines=lines, terminal=position.terminal or None)


# --------------------------------------------------------------------------------------------
# Web tier
# --------------------------------------------------------------------------------------------
class AnalysisService:
    def start(self, *, game: Game, user: Any, preset: str, force: bool = False) -> tuple[AnalysisRun, bool]:
        if preset not in get_presets():
            raise DomainError("Unknown analysis preset.", code="invalid_preset")
        config = build_run_config(preset)
        config_hash = stable_hash(config)
        with transaction.atomic():
            Game.objects.select_for_update().filter(pk=game.pk).first()  # serialise concurrent starts
            active = AnalysisRun.objects.filter(
                game=game, config_hash=config_hash, status__in=ACTIVE_JOB_STATUSES
            ).first()
            if active is not None:
                return active, False
            if not force:
                done = AnalysisRun.objects.filter(
                    game=game, config_hash=config_hash, status=JobStatus.COMPLETED
                ).first()
                if done is not None:
                    return done, False
            run = AnalysisRun.objects.create(
                game=game, requested_by=user, preset=preset, config=config, config_hash=config_hash,
                positions_total=game.ply_count + 1,
            )
            transaction.on_commit(lambda: enqueue_analysis(run))
        return run, True

    def cancel(self, run: AnalysisRun) -> AnalysisRun:
        if run.status in FINAL_JOB_STATUSES:
            return run
        if run.status == JobStatus.QUEUED:
            run.status = JobStatus.CANCELLED
            run.finished_at = timezone.now()
        run.cancel_requested = True
        run.save(update_fields=["status", "finished_at", "cancel_requested", "updated_at"])
        return run


def enqueue_analysis(run: AnalysisRun) -> None:
    from .tasks import analyse_game

    time_cap = float(run.config["engine"]["time_cap_s"])
    soft_limit = int(run.positions_total * (time_cap + 0.5) + 120)
    try:
        result = analyse_game.apply_async(args=[str(run.id)], soft_time_limit=soft_limit, time_limit=soft_limit + 60)
    except Exception:
        logger.exception("Could not enqueue analysis %s", run.id)
        run.mark_failed("queue_unavailable", "The analysis queue is unavailable. Please try again shortly.")
        return
    AnalysisRun.objects.filter(id=run.id).update(celery_task_id=result.id or "")


# --------------------------------------------------------------------------------------------
# Worker tier
# --------------------------------------------------------------------------------------------
class AnalysisExecutor:
    """Runs an AnalysisRun to completion. Idempotent and resumable."""

    def __init__(self, engine_factory: Callable[[], StockfishEngine] = get_engine) -> None:
        self.engine_factory = engine_factory

    def execute(self, run_id: str) -> None:
        run = AnalysisRun.objects.select_related("game").filter(id=run_id).first()
        if run is None or run.status in FINAL_JOB_STATUSES:
            return
        if run.cancel_requested:
            self._finish(run, JobStatus.CANCELLED)
            return
        now = timezone.now()
        run.status = JobStatus.RUNNING
        run.started_at = run.started_at or now
        run.heartbeat_at = now
        run.save(update_fields=["status", "started_at", "heartbeat_at", "updated_at"])
        try:
            boards = build_boards(run.game)
            if not self._analyse_positions(run, boards):
                return
            self._classify(run, boards)
        except EngineUnavailableError:
            run.mark_failed("engine_unavailable", "The chess engine is unavailable right now. Please try again later.")
        except SoftTimeLimitExceeded:
            run.mark_failed("timeout", "Analysis took too long and was stopped. Try the Quick preset.")
        except DomainError as exc:
            run.mark_failed(exc.code, exc.message)
        except Exception:
            logger.exception("Analysis %s failed", run.id)
            run.mark_failed("internal_error", "Analysis failed unexpectedly. Please try again.")

    def _finish(self, run: AnalysisRun, status: str) -> None:
        run.status = status
        run.finished_at = timezone.now()
        run.save(update_fields=["status", "finished_at", "updated_at"])

    def _analyse_positions(self, run: AnalysisRun, boards: list[chess.Board]) -> bool:
        engine = self.engine_factory()
        engine_cfg = run.config["engine"]
        cache_key = engine_cache_key(engine.name, engine_cfg)
        if run.engine_name != engine.name:
            run.engine_name = engine.name
            run.save(update_fields=["engine_name", "updated_at"])
        limits = SearchLimits(depth=engine_cfg["depth"], time_s=engine_cfg["time_cap_s"],
                              multipv=engine_cfg["multipv"])
        done = set(run.positions.values_list("ply", flat=True))
        hits = run.cache_hits
        for ply, board in enumerate(boards):
            if ply in done:
                continue
            if AnalysisRun.objects.filter(id=run.id, cancel_requested=True).exists():
                self._finish(run, JobStatus.CANCELLED)
                return False
            evaluation, from_cache = self._evaluate(board, engine, limits, cache_key, str(run.id))
            self._store_position(run, ply, board, evaluation, from_cache)
            done.add(ply)
            hits += int(from_cache)
            AnalysisRun.objects.filter(id=run.id).update(
                positions_done=len(done), cache_hits=hits, heartbeat_at=timezone.now()
            )
        run.refresh_from_db()
        return True

    @staticmethod
    def _evaluate(board: chess.Board, engine: StockfishEngine, limits: SearchLimits, cache_key: str,
                  game_token: str) -> tuple[PositionEval, bool]:
        terminal = terminal_evaluation(board)
        if terminal is not None:
            return PositionEval(eval=terminal[0], terminal=terminal[1]), False
        epd = board.epd()
        # History-dependent positions (repetitions, near the 50-move rule) are not cacheable.
        cacheable = not board.is_repetition(2) and board.halfmove_clock < 80
        if cacheable:
            cached = PositionEvaluation.objects.filter(epd=epd, config_hash=cache_key).first()
            if cached is not None:
                lines = lines_from_json(cached.lines)
                return PositionEval(eval=lines[0].eval, lines=tuple(lines)), True
        lines = engine.analyse(board, limits, game_token=game_token)
        if not lines:
            raise EngineUnavailableError("no_result", "The engine returned no evaluation.")
        if cacheable:
            try:
                with transaction.atomic():
                    PositionEvaluation.objects.get_or_create(
                        epd=epd, config_hash=cache_key,
                        defaults={"lines": lines_to_json(lines), "engine_name": engine.name},
                    )
            except IntegrityError:
                pass  # another worker cached it concurrently
        return PositionEval(eval=lines[0].eval, lines=tuple(lines)), False

    @staticmethod
    def _store_position(run: AnalysisRun, ply: int, board: chess.Board, evaluation: PositionEval,
                        from_cache: bool) -> None:
        data = evaluation.eval.to_dict()
        with transaction.atomic():
            position = PositionAnalysis.objects.create(
                run=run, ply=ply, fen=board.fen(), eval_cp=data["cp"], eval_mate=data["mate"],
                eval_winner=data["winner"] or "", best_move_uci=evaluation.best_move or "",
                depth=evaluation.lines[0].depth if evaluation.lines else None,
                terminal=evaluation.terminal or "", from_cache=from_cache,
            )
            pvs = []
            for rank, line in enumerate(evaluation.lines, start=1):
                uci, san = pv_to_san(board, line.pv)
                line_data = line.eval.to_dict()
                pvs.append(PrincipalVariation(
                    position=position, rank=rank, eval_cp=line_data["cp"], eval_mate=line_data["mate"],
                    eval_winner=line_data["winner"] or "", moves_uci=uci, moves_san=san, depth=line.depth,
                ))
            PrincipalVariation.objects.bulk_create(pvs)

    def _classify(self, run: AnalysisRun, boards: list[chess.Board]) -> None:
        positions = list(run.positions.prefetch_related("lines").order_by("ply"))
        evals = [position_eval_from_model(p) for p in positions]
        thresholds = Thresholds.from_mapping(run.config["thresholds"])
        game_moves = list(run.game.moves.order_by("ply"))
        verdicts: list[MoveVerdict] = []
        rows: list[MoveAnalysis] = []
        annotations: list[list[dict[str, Any]]] = []
        for game_move in game_moves:
            k = game_move.ply
            board_before = boards[k - 1]
            played = chess.Move.from_uci(game_move.uci)
            verdict = classify_move(
                board_before=board_before, played=played, before=evals[k - 1], after=evals[k],
                prev_opponent=evals[k - 2] if k >= 2 else None, thresholds=thresholds, ply=k,
            )
            verdicts.append(verdict)
            best_san = ""
            if verdict.best_uci:
                best_move = chess.Move.from_uci(verdict.best_uci)
                best_san = board_before.san(best_move) if board_before.is_legal(best_move) else ""
            rows.append(MoveAnalysis(
                run=run, game_move=game_move, ply=k, color=color_name(verdict.color),
                played_uci=verdict.played_uci, played_san=game_move.san,
                best_uci=verdict.best_uci or "", best_san=best_san,
                **MoveAnalysis_eval(verdict.eval_before, "before"),
                **MoveAnalysis_eval(verdict.eval_after, "after"),
                played_eval_source=verdict.played_eval_source, win_before=verdict.win_before,
                win_after=verdict.win_after, win_loss=verdict.win_loss, cp_loss=verdict.cp_loss,
                accuracy=verdict.accuracy, classification=verdict.classification.value,
                flags=[f.value for f in verdict.flags], phase=verdict.phase.value,
            ))
            annotations.append(self._annotate(board_before, played, verdict, evals[k - 1], evals[k]))

        with transaction.atomic():
            MoveAnalysis.objects.filter(run=run).delete()
            created = MoveAnalysis.objects.bulk_create(rows)
            TacticalAnnotation.objects.bulk_create(
                TacticalAnnotation(move=move, order=i, **data)
                for move, items in zip(created, annotations, strict=True)
                for i, data in enumerate(items)
            )
            run.summary = summarize(verdicts)
            run.status = JobStatus.COMPLETED
            run.finished_at = timezone.now()
            run.save(update_fields=["summary", "status", "finished_at", "updated_at"])

    @staticmethod
    def _annotate(board_before: chess.Board, played: chess.Move, verdict: MoveVerdict,
                  before: PositionEval, after: PositionEval) -> list[dict[str, Any]]:
        if not verdict.needs_attention:
            return []
        best_pv = [chess.Move.from_uci(u) for u in (before.lines[0].pv if before.lines else ())]
        refutation = [chess.Move.from_uci(u) for u in (after.lines[0].pv if after.lines else ())]
        mover = verdict.color
        best_mate = verdict.eval_before.pov_mate(mover) if Flag.MISSED_MATE in verdict.flags else None
        allowed = verdict.eval_after.pov_mate(not mover) if Flag.ALLOWED_MATE in verdict.flags else None
        found = detect_tactics(
            board_before=board_before, played=played, best_pv=best_pv, refutation_pv=refutation,
            best_mate_for_mover=best_mate, allowed_mate_in=allowed,
            include_best_line=verdict.played_eval_source != "best",
        )
        return [
            {k: v for k, v in a.to_dict().items()}
            for a in found
        ]


def MoveAnalysis_eval(evaluation: Evaluation, prefix: str) -> dict[str, Any]:  # noqa: N802
    data = evaluation.to_dict()
    return {f"{prefix}_cp": data["cp"], f"{prefix}_mate": data["mate"], f"{prefix}_winner": data["winner"] or ""}


# --------------------------------------------------------------------------------------------
# Exploration probes (single-position analysis for user-explored variations)
# --------------------------------------------------------------------------------------------
class ProbeService:
    PENDING_TTL = 90

    def evaluate(self, fen: str) -> dict[str, Any]:
        board = validate_fen(fen)
        terminal = terminal_evaluation(board)
        if terminal is not None:
            return {"status": "completed", "fen": board.fen(), "terminal": terminal[1],
                    "eval": terminal[0].to_dict(), "lines": []}
        key = probe_cache_key()
        cached = PositionEvaluation.objects.filter(epd=board.epd(), config_hash=key).first()
        if cached is not None:
            return probe_payload(board, lines_from_json(cached.lines))
        if cache.add(pending_key(key, board), 1, timeout=self.PENDING_TTL):
            from .tasks import probe_position

            try:
                probe_position.apply_async(args=[board.fen()], soft_time_limit=30, time_limit=45)
            except Exception:
                cache.delete(pending_key(key, board))
                logger.exception("Could not enqueue probe")
                raise DomainError("The engine queue is unavailable.", code="queue_unavailable") from None
        return {"status": "pending", "fen": board.fen()}


def pending_key(config_key: str, board: chess.Board) -> str:
    return "probe-pending:" + stable_hash([config_key, board.epd()])


def validate_fen(fen: str) -> chess.Board:
    if not isinstance(fen, str) or len(fen) > 100:
        raise DomainError("Invalid position.", code="invalid_fen")
    try:
        board = chess.Board(fen.strip())
    except ValueError:
        raise DomainError("Invalid position (FEN).", code="invalid_fen") from None
    if board.status() != chess.STATUS_VALID:
        raise DomainError("This is not a legal chess position.", code="illegal_position")
    return board


def probe_payload(board: chess.Board, lines: list[EngineLine]) -> dict[str, Any]:
    out = []
    for line in lines:
        uci, san = pv_to_san(board, line.pv)
        out.append({"eval": line.eval.to_dict(), "moves_uci": uci, "moves_san": san, "depth": line.depth})
    return {"status": "completed", "fen": board.fen(), "terminal": None,
            "eval": lines[0].eval.to_dict() if lines else None, "lines": out}


def run_probe(fen: str, engine_factory: Callable[[], StockfishEngine] = get_engine) -> None:
    board = validate_fen(fen)
    key = probe_cache_key()
    try:
        if PositionEvaluation.objects.filter(epd=board.epd(), config_hash=key).exists():
            return
        engine = engine_factory()
        cfg = probe_config()
        limits = SearchLimits(depth=cfg["depth"], time_s=cfg["time_cap_s"], multipv=cfg["multipv"])
        lines = engine.analyse(board, limits)
        if lines:
            try:
                with transaction.atomic():
                    PositionEvaluation.objects.get_or_create(
                        epd=board.epd(), config_hash=key,
                        defaults={"lines": lines_to_json(lines), "engine_name": engine.name},
                    )
            except IntegrityError:
                pass
    finally:
        cache.delete(pending_key(key, board))
