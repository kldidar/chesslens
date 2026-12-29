"""Export real ChessLens analyses of public-domain games for the design prototypes.

Each game in the PGN file goes through ChessLens's own PGN parser and analysis executor (Stockfish,
the chosen preset) inside one database transaction that is always rolled back, so nothing is stored.
The output keeps the API report shape (`summary`, `positions`, `moves`) plus the game fields the
prototypes show; engine lines are cut to their first ten plies. For each mistake and blunder it also
stores ChessLens's deterministic, engine-based coach text (`coach_engine_text`), the text users see
when no AI provider is configured. Nothing is edited by hand afterwards.

Usage, from `backend/` with `scripts/dev-services.sh start` running:

    uv run python ../docs/design/tools/export_analysis.py \
        ../docs/design/prototypes/data/classic-games.pgn \
        ../docs/design/prototypes/data/analyses.json
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path
from typing import Any, Literal

BACKEND = Path(__file__).resolve().parents[3] / "backend"
GAME_FIELDS = (
    "white", "black", "white_elo", "black_elo", "event", "site", "date", "result", "final_status",
    "eco", "opening", "ply_count",
)
POSITION_FIELDS = ("ply", "fen", "eval", "best_move", "lines")
MOVE_DROP = {"id", "run_id"}


LINE_PLIES = 10  # engine lines are cut to their first plies; the prototypes show no more
# The coach card shows ChessLens's deterministic, engine-based explanation: what users get without an
# AI provider. It is never labelled as AI text or as engine-checked AI text.
COACH_FOR = ("mistake", "blunder")
COACH_LEVEL: Literal["intermediate"] = "intermediate"


class _RollbackError(Exception):
    """Raised to roll back the export transaction."""


def _trim_position(position: dict[str, Any]) -> dict[str, Any]:
    kept = {k: position[k] for k in POSITION_FIELDS if k in position}
    kept["lines"] = [
        {**line, "moves_uci": line["moves_uci"][:LINE_PLIES], "moves_san": line["moves_san"][:LINE_PLIES]}
        for line in kept.get("lines", [])
    ]
    return kept


def _stockfish_version(path: str) -> str:
    # The path is the configured engine binary (settings.STOCKFISH_PATH), not user input.
    out = subprocess.run([path], input="uci\nquit\n", capture_output=True, text=True, timeout=20).stdout  # noqa: S603
    first = next((line for line in out.splitlines() if line.startswith("id name ")), "")
    return first.removeprefix("id name ").strip() or "Stockfish (version not reported)"


def export(pgn_path: Path, out_path: Path, preset: str) -> None:
    sys.path.insert(0, str(BACKEND))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings_test")
    import django

    django.setup()
    from django.conf import settings
    from django.contrib.auth import get_user_model
    from django.db import transaction

    from apps.ai_coach.context import build_move_context
    from apps.ai_coach.deterministic import explain
    from apps.chess_analysis.engine import shutdown_engine
    from apps.chess_analysis.serializers import analysis_report
    from apps.chess_analysis.services import AnalysisExecutor, AnalysisService
    from apps.games.pgn import parse_pgn
    from apps.games.services import create_game_from_parsed

    text = pgn_path.read_text(encoding="utf-8")
    games: list[dict[str, Any]] = []
    try:
        with transaction.atomic():
            user = get_user_model().objects.create_user("design-export@invalid.example", None)
            parsed_all = parse_pgn(
                text, max_games=settings.PGN_MAX_GAMES_PER_IMPORT, max_plies=settings.ANALYSIS_MAX_PLIES
            )
            for parsed in parsed_all.games:
                if parsed.issues:
                    raise SystemExit(f"game {parsed.index + 1} has PGN issues: {parsed.issues}")
                game = create_game_from_parsed(user, parsed)
                run, _ = AnalysisService().start(game=game, user=user, preset=preset)
                AnalysisExecutor().execute(str(run.id))
                run.refresh_from_db()
                if run.status != "completed":
                    raise SystemExit(f"game {parsed.index + 1}: analysis ended as {run.status} ({run.error_code})")
                report = analysis_report(run)
                coach = {
                    str(move.ply): explain(build_move_context(move), COACH_LEVEL).model_dump(mode="json")
                    for move in run.moves.filter(classification__in=COACH_FOR).order_by("ply")
                }
                games.append({
                    "game": {field: getattr(game, field) for field in GAME_FIELDS},
                    "summary": report["summary"],
                    "positions": [_trim_position(p) for p in report["positions"]],
                    "moves": [{k: v for k, v in m.items() if k not in MOVE_DROP} for m in report["moves"]],
                    "coach_engine_text": coach,
                })
                print(f"analysed {game.white} - {game.black}: {game.ply_count} plies", file=sys.stderr)
            raise _RollbackError
    except _RollbackError:
        pass
    finally:
        shutdown_engine()

    payload = {
        "source": (
            f"Real ChessLens analyses run on {date.today().isoformat()} with the '{preset}' preset "
            f"({_stockfish_version(settings.STOCKFISH_PATH)}), by docs/design/tools/export_analysis.py. "
            "Public-domain games; not user data. Nothing was edited by hand."
        ),
        "preset": preset,
        "games": games,
    }
    out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        raise SystemExit(__doc__)
    export(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3] if len(sys.argv) == 4 else "standard")
