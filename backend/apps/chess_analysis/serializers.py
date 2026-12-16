"""Response shapes for analysis endpoints (plain dicts keep the payload explicit and fast)."""

from __future__ import annotations

from typing import Any

from .models import AnalysisRun, MoveAnalysis, PositionAnalysis


def eval_dict(cp: int | None, mate: int | None, winner: str) -> dict[str, Any]:
    return {"cp": cp, "mate": mate, "winner": winner or None}


def analysis_brief(run: AnalysisRun) -> dict[str, Any]:
    total = max(run.positions_total, 1)
    return {
        "id": str(run.id),
        "game_id": str(run.game_id),
        "status": run.status,
        "preset": run.preset,
        "engine": run.engine_name,
        "positions_done": run.positions_done,
        "positions_total": run.positions_total,
        "progress": round(min(run.positions_done / total, 1.0), 4),
        "cache_hits": run.cache_hits,
        "error": {"code": run.error_code, "message": run.error_message} if run.error_code else None,
        "summary": run.summary or None,
        "created_at": run.created_at.isoformat(),
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "finished_at": run.finished_at.isoformat() if run.finished_at else None,
    }


def position_dict(position: PositionAnalysis) -> dict[str, Any]:
    return {
        "ply": position.ply,
        "fen": position.fen,
        "eval": eval_dict(position.eval_cp, position.eval_mate, position.eval_winner),
        "best_move": position.best_move_uci or None,
        "depth": position.depth,
        "terminal": position.terminal or None,
        "lines": [
            {
                "rank": pv.rank,
                "eval": eval_dict(pv.eval_cp, pv.eval_mate, pv.eval_winner),
                "moves_uci": pv.moves_uci,
                "moves_san": pv.moves_san,
                "depth": pv.depth,
            }
            for pv in position.lines.all()
        ],
    }


def move_dict(move: MoveAnalysis) -> dict[str, Any]:
    return {
        "id": move.id,
        "ply": move.ply,
        "color": move.color,
        "played": {"uci": move.played_uci, "san": move.played_san},
        "best": {"uci": move.best_uci, "san": move.best_san} if move.best_uci else None,
        "eval_before": eval_dict(move.before_cp, move.before_mate, move.before_winner),
        "eval_after": eval_dict(move.after_cp, move.after_mate, move.after_winner),
        "played_eval_source": move.played_eval_source,
        "win_before": move.win_before,
        "win_after": move.win_after,
        "win_loss": move.win_loss,
        "cp_loss": move.cp_loss,
        "accuracy": move.accuracy,
        "classification": move.classification,
        "flags": move.flags,
        "phase": move.phase,
        "annotations": [
            {
                "motif": a.motif, "line": a.line, "confidence": a.confidence, "description": a.description,
                "squares": a.squares, "arrows": a.arrows, "evidence": a.evidence,
            }
            for a in move.annotations.all()
        ],
    }


def analysis_report(run: AnalysisRun) -> dict[str, Any]:
    positions = run.positions.prefetch_related("lines").order_by("ply")
    moves = run.moves.prefetch_related("annotations").order_by("ply")
    return {
        **analysis_brief(run),
        "config": run.config,
        "positions": [position_dict(p) for p in positions],
        "moves": [move_dict(m) for m in moves],
    }
