"""Video input model and scene planner.

The planner turns a game, its analysis and a :class:`VideoConfig` into a timeline of segments with
exact frame counts. It is pure (no I/O, no randomness), so the same inputs always produce the same
timeline. When the requested duration is too short it degrades in a fixed order: faster playback,
condensed playback around the moments, fewer (lowest-priority) moments, shorter texts and lines.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Literal

from .config import SPEEDS, VideoConfig

# Segment timings in seconds.
TITLE_S = 3.5
SUMMARY_S = 6.0
MOMENT_INTRO_S = 1.8
LINE_PLY_S = 0.85
LINE_HOLD_S = 0.8
CUT_S = 0.9
READ_WORDS_PER_S = 3.0
READ_MIN_S, READ_MAX_S = 4.0, 11.0
MIN_SPM = 0.25
CONDENSED_WINDOW = 4  # plies played before each moment (and at the end) in condensed mode
MAX_LINE_PLIES = 4
SEVERITY = {"blunder": 3, "mistake": 2, "inaccuracy": 1}


# -- input --------------------------------------------------------------------------------------------
@dataclass(frozen=True)
class MovePoint:
    ply: int
    san: str
    uci: str
    fen_before: str
    fen_after: str
    classification: str | None  # None when the move was not analysed
    white_win: float  # White's winning chances after the move, 0-100
    eval_label: str  # White-relative, e.g. "+0.35", "M3", "1-0"


@dataclass(frozen=True)
class LineDemo:
    kind: Literal["reply", "best"]
    start_fen: str
    uci: list[str]
    san: list[str]


@dataclass(frozen=True)
class Moment:
    ply: int
    move_label: str  # "15… Nxd7"
    classification: str
    eval_before: str
    eval_after: str
    win_loss: float
    flags: list[str]
    headline: str
    sections: list[tuple[str, str]]  # (title, text)
    source: str  # "ai" | "engine"
    checked: bool
    reply: LineDemo | None
    best: LineDemo | None

    @property
    def priority(self) -> tuple[int, int, float]:
        mate = int(bool({"allowed_mate", "missed_mate"} & set(self.flags)))
        return SEVERITY.get(self.classification, 0), mate, self.win_loss


@dataclass(frozen=True)
class SideSummary:
    name: str
    elo: int | None
    accuracy: float | None
    counts: dict[str, int]


@dataclass(frozen=True)
class VideoInput:
    title: str
    subtitle: str
    result: str
    initial_fen: str
    initial_white_win: float
    moves: list[MovePoint]
    moments: list[Moment]  # all candidates, any order
    white: SideSummary
    black: SideSummary
    lessons: list[str]
    credit: str
    orientation_white: bool = True


# -- timeline -----------------------------------------------------------------------------------------
SegmentKind = Literal["title", "move", "cut", "moment", "explain", "line", "back", "summary"]


@dataclass(frozen=True)
class Segment:
    kind: SegmentKind
    frames: int
    ply: int = 0  # game ply shown (after the move) — for "move": the move being animated
    anim_frames: int = 0
    moment: Moment | None = None
    line: LineDemo | None = None
    skipped: int = 0  # for "cut": number of plies skipped


@dataclass
class Plan:
    segments: list[Segment]
    fps: int
    moments: list[int]
    dropped_moments: list[int] = field(default_factory=list)
    condensed: bool = False
    seconds_per_move: float = 0.0

    @property
    def total_frames(self) -> int:
        return sum(s.frames for s in self.segments)

    @property
    def duration(self) -> float:
        return self.total_frames / self.fps

    def to_dict(self) -> dict[str, object]:
        return {
            "duration_seconds": round(self.duration, 2),
            "frames": self.total_frames,
            "fps": self.fps,
            "moments": self.moments,
            "dropped_moments": self.dropped_moments,
            "condensed": self.condensed,
            "seconds_per_move": round(self.seconds_per_move, 2),
        }


class PlanError(ValueError):
    pass


def reading_seconds(moment: Moment, scale: float = 1.0) -> float:
    words = len(moment.headline.split()) + sum(len(text.split()) for _, text in moment.sections)
    return max(READ_MIN_S * min(scale, 1.0), min(READ_MAX_S, words / READ_WORDS_PER_S) * scale)


def select_moments(data: VideoInput, config: VideoConfig) -> list[Moment]:
    by_ply = {m.ply: m for m in data.moments}
    if config.moments is not None:
        missing = [p for p in config.moments if p not in by_ply]
        if missing:
            raise PlanError(f"No explainable mistake at ply {', '.join(map(str, missing))}.")
        return [by_ply[p] for p in config.moments]
    ranked = sorted(data.moments, key=lambda m: (m.priority, -m.ply), reverse=True)
    return sorted(ranked[: config.max_moments], key=lambda m: m.ply)


class _Builder:
    def __init__(self, data: VideoInput, config: VideoConfig, fps: int) -> None:
        self.data = data
        self.config = config
        self.fps = fps

    def f(self, seconds: float) -> int:
        return max(1, round(seconds * self.fps))

    def build(
        self, moments: list[Moment], spm: float, condensed: bool, read_scale: float, line_plies: int
    ) -> list[Segment]:
        segs: list[Segment] = [Segment("title", self.f(TITLE_S))]
        plies = len(self.data.moves)
        moment_at = {m.ply: m for m in moments}
        keep = self._kept_plies(plies, moments, condensed)
        anim = self.f(min(0.45, 0.62 * spm))
        slot = max(anim + 1, self.f(spm))
        skipped = 0
        for move in self.data.moves:
            if move.ply not in keep:
                skipped += 1
                continue
            if skipped:
                segs.append(Segment("cut", self.f(CUT_S), ply=move.ply - 1, skipped=skipped))
                skipped = 0
            segs.append(Segment("move", slot, ply=move.ply, anim_frames=anim))
            moment = moment_at.get(move.ply)
            if moment is not None:
                segs.extend(self._moment(moment, read_scale, line_plies))
        if skipped:
            segs.append(Segment("cut", self.f(CUT_S), ply=plies, skipped=skipped))
        segs.append(Segment("summary", self.f(SUMMARY_S), ply=plies))
        return segs

    @staticmethod
    def _kept_plies(plies: int, moments: list[Moment], condensed: bool) -> set[int]:
        if not condensed:
            return set(range(1, plies + 1))
        keep: set[int] = set(range(max(1, plies - CONDENSED_WINDOW + 1), plies + 1))
        for m in moments:
            keep.update(range(max(1, m.ply - CONDENSED_WINDOW + 1), m.ply + 1))
        return keep

    def _moment(self, moment: Moment, read_scale: float, line_plies: int) -> list[Segment]:
        segs = [Segment("moment", self.f(MOMENT_INTRO_S), ply=moment.ply, moment=moment)]
        if self.config.explanations and moment.sections:
            segs.append(Segment("explain", self.f(reading_seconds(moment, read_scale)), ply=moment.ply, moment=moment))
        lines = [moment.reply] + ([moment.best] if self.config.best_line else [])
        for line in lines:
            if line is None or not line.uci:
                continue
            shown = LineDemo(line.kind, line.start_fen, line.uci[:line_plies], line.san[:line_plies])
            frames = self.f(LINE_PLY_S * len(shown.uci) + LINE_HOLD_S)
            segs.append(Segment("line", frames, ply=moment.ply, moment=moment, line=shown,
                                anim_frames=self.f(LINE_PLY_S)))
        if len(segs) > 1:
            segs.append(Segment("back", self.f(0.5), ply=moment.ply, moment=moment))
        return segs


def plan_video(data: VideoInput, config: VideoConfig, fps: int, max_seconds: int) -> Plan:
    if not data.moves:
        raise PlanError("The game has no moves to show.")
    target = min(config.target_duration, max_seconds)
    builder = _Builder(data, config, fps)
    moments = select_moments(data, config)
    dropped: list[int] = []
    spm = SPEEDS[config.speed]
    condensed = False
    read_scale = 1.0
    line_plies = MAX_LINE_PLIES

    def seconds() -> float:
        return sum(s.frames for s in builder.build(moments, spm, condensed, read_scale, line_plies)) / fps

    # 1. Faster playback.
    while seconds() > target and spm - 0.05 >= MIN_SPM:
        spm = round(spm - 0.05, 2)
    # 2. Only play the moves leading into each moment.
    if seconds() > target:
        condensed = True
    # 3. Drop the least important automatically chosen moments.
    while seconds() > target and config.moments is None and len(moments) > 1:
        weakest = min(moments, key=lambda m: (m.priority, -m.ply))
        moments = [m for m in moments if m is not weakest]
        dropped.append(weakest.ply)
    # 4. Shorter reading time and lines.
    for scale, plies in ((0.8, 3), (0.65, 2)):
        if seconds() <= target:
            break
        read_scale, line_plies = scale, plies
    segments = builder.build(moments, spm, condensed, read_scale, line_plies)
    total = sum(s.frames for s in segments) / fps
    if total > max_seconds:
        raise PlanError(
            f"Even condensed, this video needs {math.ceil(total)} s; the limit is {max_seconds} s. "
            "Select fewer moments."
        )
    return Plan(segments, fps, [m.ply for m in moments], sorted(dropped), condensed, spm)
