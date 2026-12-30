"""Frame compositor: turns a :class:`~.scenes.Plan` into RGB frames.

Everything drawn comes from the :class:`~.scenes.VideoInput` (stored analysis + explanations): no
randomness, no wall-clock values, so the same plan always yields byte-identical frames. Static
layers (chrome, board positions, text panels, the full evaluation graph) are rendered once and
cached; per-frame work is mostly pasting, which keeps a 1080p frame at a few milliseconds.
"""

from __future__ import annotations

import math
from collections import OrderedDict
from collections.abc import Iterator
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

import cairosvg
import chess
from PIL import Image, ImageDraw, ImageFont

from .config import VideoConfig
from .palette import RGB, load_palette
from .scenes import LineDemo, Moment, MovePoint, Plan, Segment, SideSummary, VideoInput

ASSETS = Path(__file__).resolve().parent / "assets"
FONT_FILES = {"sans": "Inter.ttf", "serif": "Fraunces.ttf", "mono": "JetBrainsMono.ttf"}

RGBA = tuple[int, int, int, int]


def with_alpha(color: RGB, alpha: int) -> RGBA:
    return color[0], color[1], color[2], alpha


# Colours are the app's Graphite roles, read from the design tokens (palette.py, DUP-1, ADR-0016).
PALETTE = load_palette()
_ROLE, _BOARD = PALETTE.roles, PALETTE.board
SUNKEN, CANVAS, SURFACE, RAISED = _ROLE["sunken"], _ROLE["canvas"], _ROLE["surface"], _ROLE["raised"]
HAIRLINE, CONTROL = _ROLE["hairline"], _ROLE["control"]
PRIMARY, SECONDARY, MUTED = _ROLE["primary"], _ROLE["secondary"], _ROLE["muted"]
ACCENT, ACCENT_INK, ON_ACCENT = _ROLE["accent"], _ROLE["accent-ink"], _ROLE["on-accent"]
CHART_WHITE_FILL, CHART_BLACK_FILL = _ROLE["chart-white-fill"], _ROLE["chart-black-fill"]
CHART_LINE, CHART_BASELINE, CHART_GRID = _ROLE["chart-line"], _ROLE["chart-baseline"], _ROLE["chart-grid"]
CHART_RING, CHART_CURSOR = _ROLE["chart-ring"], _ROLE["chart-cursor"]

CLASS_COLORS: dict[str, RGB] = {
    name: _ROLE[f"q-{name}"]
    for name in ("best", "excellent", "good", "forced", "inaccuracy", "mistake", "blunder")
}
CLASS_LABELS = {
    "best": "Best", "excellent": "Excellent", "good": "Good", "forced": "Only move",
    "inaccuracy": "Inaccuracy", "mistake": "Mistake", "blunder": "Blunder",
}
CLASS_SYMBOLS = {"inaccuracy": "?!", "mistake": "?", "blunder": "??"}
PLURALS = {"inaccuracy": "inaccuracies", "mistake": "mistakes", "blunder": "blunders"}
FLAG_LABELS = {"allowed_mate": "Allowed mate", "missed_mate": "Missed mate", "missed_opportunity": "Missed chance"}
# A line's label and squares use the legible class inks; its arrow on the board uses the board's arrow colours.
BEST_LINE_COLOR = _ROLE["q-ink-best"]
REPLY_LINE_COLOR = _ROLE["q-ink-blunder"]
BEST_ARROW_COLOR = _BOARD["arrow-engine"]
REPLY_ARROW_COLOR = _BOARD["arrow-refutation"]

THEMES: dict[str, tuple[RGB, RGB]] = PALETTE.board_themes


def last_move_color(square: int) -> RGB:
    """The board's last-move colour for a square: one shade for light squares, one for dark (as in the app)."""
    dark = (chess.square_file(square) + chess.square_rank(square)) % 2 == 0
    return _BOARD["highlight-dark"] if dark else _BOARD["highlight-light"]


def ease(t: float) -> float:
    """Cubic ease-in-out on [0, 1]."""
    t = min(1.0, max(0.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def moment_color(moment: Moment) -> RGB:
    return CLASS_COLORS[moment.classification] if moment.classification in CLASS_SYMBOLS else ACCENT


def moment_symbol(moment: Moment) -> str:
    return CLASS_SYMBOLS.get(moment.classification, "?!")


def moment_label(moment: Moment) -> str:
    for flag in ("allowed_mate", "missed_mate"):
        if flag in moment.flags:
            return FLAG_LABELS[flag]
    if moment.classification in CLASS_SYMBOLS:
        return CLASS_LABELS[moment.classification]
    for flag in moment.flags:
        if flag in FLAG_LABELS:
            return FLAG_LABELS[flag]
    return CLASS_LABELS.get(moment.classification, "Key moment")


def with_opacity(image: Image.Image, opacity: float) -> Image.Image:
    if opacity >= 1.0:
        return image
    faded = image.copy()
    faded.putalpha(faded.getchannel("A").point(lambda a: round(a * max(0.0, opacity))))
    return faded


# -- fonts and text -----------------------------------------------------------------------------------
class Fonts:
    """Variable fonts pinned to an explicit weight and optical size per (family, size, weight)."""

    def __init__(self) -> None:
        self._cache: dict[tuple[str, int, int], ImageFont.FreeTypeFont] = {}

    def get(self, family: str, size: int, weight: int = 400) -> ImageFont.FreeTypeFont:
        key = (family, size, weight)
        font = self._cache.get(key)
        if font is None:
            font = ImageFont.truetype(str(ASSETS / "fonts" / FONT_FILES[family]), size)
            values: list[float] = []
            for axis in font.get_variation_axes():
                raw_name = axis["name"]
                name = (raw_name.decode() if isinstance(raw_name, bytes) else str(raw_name)).lower()
                lo, hi = float(axis["minimum"] or 0), float(axis["maximum"] or 0)
                if name == "weight":
                    value = float(weight)
                elif name.startswith("optical"):
                    value = float(size)
                elif name == "softness":
                    value = 30.0
                elif name == "wonky":
                    value = 0.0
                else:
                    value = float(axis["default"] or lo)
                values.append(min(hi, max(lo, value)))
            if values:
                font.set_variation_by_axes(values)
            self._cache[key] = font
        return font


def text_width(font: ImageFont.FreeTypeFont, text: str) -> float:
    return float(font.getlength(text))


def wrap(text: str, font: ImageFont.FreeTypeFont, width: float) -> list[str]:
    lines: list[str] = []
    for paragraph in text.split("\n"):
        current = ""
        for word in paragraph.split():
            candidate = f"{current} {word}" if current else word
            if current and text_width(font, candidate) > width:
                lines.append(current)
                current = word
            else:
                current = candidate
        lines.append(current)
    return lines


def ellipsize(text: str, font: ImageFont.FreeTypeFont, width: float) -> str:
    if text_width(font, text) <= width:
        return text
    while text and text_width(font, text + "…") > width:
        text = text[:-1]
    return text.rstrip() + "…"


@dataclass(frozen=True)
class FittedText:
    font: ImageFont.FreeTypeFont
    lines: list[str]
    line_height: int


def fit_text(
    fonts: Fonts, text: str, family: str, weight: int, max_size: int, min_size: int,
    box: tuple[int, int], leading: float = 1.38,
) -> FittedText:
    """Largest size (down to ``min_size``) at which ``text`` fits in ``box``; ellipsizes beyond that."""
    width, height = box
    size = max_size
    while True:
        font = fonts.get(family, size, weight)
        lines = wrap(text, font, width)
        line_height = round(size * leading)
        if len(lines) * line_height <= height or size <= min_size:
            break
        size = max(min_size, size - 2)
    max_lines = max(1, height // line_height)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = ellipsize(lines[-1] + " …", font, width)
    return FittedText(font, lines, line_height)


def draw_lines(draw: ImageDraw.ImageDraw, xy: tuple[int, int], fitted: FittedText, fill: RGB | RGBA) -> int:
    x, y = xy
    for line in fitted.lines:
        draw.text((x, y), line, font=fitted.font, fill=fill)
        y += fitted.line_height
    return y


def rounded_panel(size: tuple[int, int], radius: int, fill: RGBA, outline: RGBA | None = None) -> Image.Image:
    """Antialiased rounded rectangle (drawn at 2x, then downsampled)."""
    w, h = size
    big = Image.new("RGBA", (w * 2, h * 2), (0, 0, 0, 0))
    ImageDraw.Draw(big).rounded_rectangle(
        (0, 0, w * 2 - 1, h * 2 - 1), radius=radius * 2, fill=fill, outline=outline, width=2 if outline else 0
    )
    return big.resize((w, h), Image.Resampling.LANCZOS)


def pill(fonts: Fonts, text: str, color: RGB, size: int, solid: bool = False) -> Image.Image:
    font = fonts.get("sans", size, 650)
    pad_x, height = round(size * 0.75), round(size * 1.85)
    width = round(text_width(font, text)) + pad_x * 2
    fill = with_alpha(color, 255) if solid else with_alpha(color, 46)
    image = rounded_panel((width, height), height // 2, fill, None if solid else with_alpha(color, 150))
    ImageDraw.Draw(image).text(
        (width / 2, height / 2), text, font=font, fill=ON_ACCENT if solid else color, anchor="mm"
    )
    return image


# -- layout -------------------------------------------------------------------------------------------
Rect = tuple[int, int, int, int]  # x, y, w, h


@dataclass(frozen=True)
class Layout:
    width: int
    height: int
    board: tuple[int, int, int]  # x, y, size (multiple of 8)
    bar: Rect
    header: Rect
    card: Rect
    text: Rect
    graph: Rect
    brand: tuple[int, int]
    scale: float  # font scale

    def fs(self, size: float) -> int:
        return max(1, round(size * self.scale))


LAYOUTS: dict[str, Layout] = {
    "landscape": Layout(
        1920, 1080, board=(128, 92, 896), bar=(80, 92, 24, 896), header=(1104, 92, 744, 150),
        card=(1104, 262, 744, 120), text=(1104, 412, 744, 352), graph=(1104, 788, 744, 200),
        brand=(1104, 1012), scale=1.0,
    ),
    "portrait": Layout(
        1080, 1920, board=(100, 300, 920), bar=(60, 300, 24, 920), header=(60, 92, 960, 186),
        card=(60, 1252, 960, 116), text=(60, 1400, 960, 282), graph=(60, 1702, 960, 142),
        brand=(60, 1872), scale=1.0,
    ),
    "square": Layout(
        1080, 1080, board=(78, 140, 640), bar=(44, 140, 18, 640), header=(44, 34, 992, 92),
        card=(742, 140, 294, 214), text=(44, 806, 992, 230), graph=(742, 566, 294, 214),
        brand=(742, 384), scale=0.78,
    ),
}


# -- board --------------------------------------------------------------------------------------------
Highlight = tuple[int, RGBA]  # square, colour
Arrow = tuple[int, int, RGB]  # from, to, colour
Badge = tuple[int, str, RGB]  # square, symbol, colour


@dataclass(frozen=True)
class MoveAnim:
    """Pieces that travel during a move, and what disappears."""

    travellers: list[tuple[str, int, int]]  # (sprite key, from square, to square)
    captured: tuple[str, int] | None  # (sprite key, square)
    static: dict[int, str]  # every other piece


def sprite_key(piece: chess.Piece) -> str:
    return ("w" if piece.color == chess.WHITE else "b") + piece.symbol().upper()


def piece_keys(board: chess.Board) -> dict[int, str]:
    return {square: sprite_key(piece) for square, piece in board.piece_map().items()}


def move_anim(board: chess.Board, move: chess.Move) -> MoveAnim:
    pieces = piece_keys(board)
    mover = board.piece_at(move.from_square)
    if mover is None:
        raise ValueError("no piece on the from-square")
    travellers = [(sprite_key(mover), move.from_square, move.to_square)]
    moving = {move.from_square}
    captured: tuple[str, int] | None = None
    if board.is_castling(move):
        rank = chess.square_rank(move.from_square)
        king_side = board.is_kingside_castling(move)
        rook_from = (
            move.to_square if board.piece_type_at(move.to_square) == chess.ROOK
            else chess.square(7 if king_side else 0, rank)
        )
        travellers = [(sprite_key(mover), move.from_square, chess.square(6 if king_side else 2, rank))]
        rook = board.piece_at(rook_from)
        if rook is not None:
            travellers.append((sprite_key(rook), rook_from, chess.square(5 if king_side else 3, rank)))
            moving.add(rook_from)
    elif board.is_en_passant(move):
        square = move.to_square + (-8 if mover.color == chess.WHITE else 8)
        captured = (pieces[square], square)
    elif move.to_square in pieces:
        captured = (pieces[move.to_square], move.to_square)
    skip = moving | ({captured[1]} if captured else set())
    return MoveAnim(travellers, captured, {sq: key for sq, key in pieces.items() if sq not in skip})


class BoardPainter:
    def __init__(self, size: int, theme: str, white_bottom: bool, fonts: Fonts) -> None:
        self.size = size
        self.sq = size // 8
        self.white_bottom = white_bottom
        self.light, self.dark = THEMES[theme]
        self.fonts = fonts
        self.sprites = {key: self._sprite(key) for key in (c + p for c in "wb" for p in "KQRBNP")}
        self._empty = self._draw_empty()
        self._cache: OrderedDict[object, Image.Image] = OrderedDict()
        self._badges: dict[tuple[str, RGB], Image.Image] = {}

    def _sprite(self, key: str) -> Image.Image:
        png = cairosvg.svg2png(
            url=str(ASSETS / "pieces" / "cburnett" / f"{key}.svg"), output_width=self.sq, output_height=self.sq
        )
        return Image.open(BytesIO(png)).convert("RGBA")

    def origin(self, square: int) -> tuple[int, int]:
        file, rank = chess.square_file(square), chess.square_rank(square)
        col = file if self.white_bottom else 7 - file
        row = 7 - rank if self.white_bottom else rank
        return col * self.sq, row * self.sq

    def center(self, square: int) -> tuple[float, float]:
        x, y = self.origin(square)
        return x + self.sq / 2, y + self.sq / 2

    def _draw_empty(self) -> Image.Image:
        image = Image.new("RGB", (self.size, self.size), self.light)
        draw = ImageDraw.Draw(image)
        font = self.fonts.get("sans", max(10, round(self.sq * 0.17)), 650)
        pad = max(3, round(self.sq * 0.05))
        bottom_rank = 0 if self.white_bottom else 7
        left_file = 0 if self.white_bottom else 7
        for square in chess.SQUARES:
            x, y = self.origin(square)
            file, rank = chess.square_file(square), chess.square_rank(square)
            dark = (file + rank) % 2 == 0
            if dark:
                draw.rectangle((x, y, x + self.sq - 1, y + self.sq - 1), fill=self.dark)
            text_color = self.light if dark else self.dark
            if rank == bottom_rank:
                draw.text((x + self.sq - pad, y + self.sq - pad), "abcdefgh"[file], font=font, fill=text_color,
                          anchor="rd")
            if file == left_file:
                draw.text((x + pad, y + pad), str(rank + 1), font=font, fill=text_color, anchor="lt")
        return image

    def _layer(self, highlights: tuple[Highlight, ...]) -> Image.Image:
        image = self._empty.copy()
        if highlights:
            overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
            draw = ImageDraw.Draw(overlay)
            for square, color in highlights:
                x, y = self.origin(square)
                draw.rectangle((x, y, x + self.sq - 1, y + self.sq - 1), fill=color)
            image.paste(overlay, (0, 0), overlay)
        return image

    def paste_piece(self, image: Image.Image, key: str, xy: tuple[float, float], alpha: float = 1.0) -> None:
        sprite = with_opacity(self.sprites[key], alpha)
        image.paste(sprite, (round(xy[0]), round(xy[1])), sprite)

    def render(
        self, pieces: dict[int, str], highlights: tuple[Highlight, ...] = (), arrows: tuple[Arrow, ...] = (),
        badge: Badge | None = None,
    ) -> Image.Image:
        key = (tuple(sorted(pieces.items())), highlights, arrows, badge)
        cached = self._cache.get(key)
        if cached is not None:
            self._cache.move_to_end(key)
            return cached
        image = self._layer(highlights)
        for square, piece in sorted(pieces.items()):
            self.paste_piece(image, piece, self.origin(square))
        if arrows:
            self._draw_arrows(image, arrows)
        if badge is not None:
            self._draw_badge(image, badge)
        self._cache[key] = image
        if len(self._cache) > 96:
            self._cache.popitem(last=False)
        return image

    def position(
        self, board: chess.Board, highlights: tuple[Highlight, ...] = (), arrows: tuple[Arrow, ...] = (),
        badge: Badge | None = None,
    ) -> Image.Image:
        return self.render(piece_keys(board), highlights, arrows, badge)

    def _draw_arrows(self, image: Image.Image, arrows: tuple[Arrow, ...]) -> None:
        factor = 2
        overlay = Image.new("RGBA", (self.size * factor, self.size * factor), (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        for start, end, color in arrows:
            (x0, y0), (x1, y1) = self.center(start), self.center(end)
            angle = math.atan2(y1 - y0, x1 - x0)
            length = math.hypot(x1 - x0, y1 - y0)
            shaft, head_len, head_w = self.sq * 0.16, self.sq * 0.42, self.sq * 0.44
            tip = length - self.sq * 0.12
            body = max(self.sq * 0.2, tip - head_len)
            cos, sin = math.cos(angle), math.sin(angle)
            start_at = self.sq * 0.18
            outline = [
                (start_at, -shaft / 2), (body, -shaft / 2), (body, -head_w / 2), (tip, 0.0),
                (body, head_w / 2), (body, shaft / 2), (start_at, shaft / 2),
            ]
            draw.polygon(
                [((x0 + a * cos - c * sin) * factor, (y0 + a * sin + c * cos) * factor) for a, c in outline],
                fill=with_alpha(color, 205),
            )
        overlay = overlay.resize((self.size, self.size), Image.Resampling.LANCZOS)
        image.paste(overlay, (0, 0), overlay)

    def _badge_image(self, symbol: str, color: RGB) -> Image.Image:
        key = (symbol, color)
        if key not in self._badges:
            d = round(self.sq * 0.44)
            big = Image.new("RGBA", (d * 4, d * 4), (0, 0, 0, 0))
            draw = ImageDraw.Draw(big)
            draw.ellipse((4, 4, d * 4 - 5, d * 4 - 5), fill=with_alpha(color, 255), outline=with_alpha(CHART_RING, 255),
                         width=max(4, d // 4))
            font = self.fonts.get("sans", round(d * 4 * 0.46), 800)
            draw.text((d * 2, d * 2), symbol, font=font, fill=with_alpha(ON_ACCENT, 255), anchor="mm")
            self._badges[key] = big.resize((d, d), Image.Resampling.LANCZOS)
        return self._badges[key]

    def _draw_badge(self, image: Image.Image, badge: Badge) -> None:
        square, symbol, color = badge
        sprite = self._badge_image(symbol, color)
        x, y = self.origin(square)
        bx = min(self.size - sprite.width, x + self.sq - round(sprite.width * 0.62))
        by = max(0, y - round(sprite.height * 0.38))
        image.paste(sprite, (bx, by), sprite)

    def animate(self, anim: MoveAnim, t: float, highlights: tuple[Highlight, ...]) -> Image.Image:
        """Frame of a move in progress (``t`` in [0, 1])."""
        image = self.render(anim.static, highlights).copy()
        if anim.captured is not None:
            key, square = anim.captured
            self.paste_piece(image, key, self.origin(square), alpha=1.0 - ease(min(1.0, t * 1.4)))
        e = ease(t)
        for key, start, end in anim.travellers:
            (x0, y0), (x1, y1) = self.origin(start), self.origin(end)
            self.paste_piece(image, key, (x0 + (x1 - x0) * e, y0 + (y1 - y0) * e))
        return image


# -- compositor ---------------------------------------------------------------------------------------
class FrameRenderer:
    """Renders every frame of a plan, in order. Use :meth:`frames`."""

    def __init__(self, data: VideoInput, plan: Plan, config: VideoConfig) -> None:
        self.data = data
        self.plan = plan
        self.config = config
        self.fps = plan.fps
        self.layout = LAYOUTS[config.aspect]
        self.fonts = Fonts()
        self.painter = BoardPainter(self.layout.board[2], config.theme, data.orientation_white, self.fonts)
        self.boards = [chess.Board(data.initial_fen), *(chess.Board(m.fen_after) for m in data.moves)]
        self.featured = set(plan.moments)
        self.moments = {m.ply: m for m in data.moments if m.ply in self.featured}
        self._background_img = self._background()
        self._chrome = self._draw_chrome()
        self._graph_full, self._graph_empty = self._draw_graph_layers()
        self._cache: dict[object, Image.Image] = {}
        self._last_board: Image.Image | None = None

    # -- helpers --------------------------------------------------------------------------------------
    def move(self, ply: int) -> MovePoint | None:
        return self.data.moves[ply - 1] if 1 <= ply <= len(self.data.moves) else None

    def white_win(self, ply: int) -> float:
        point = self.move(ply)
        return point.white_win if point else self.data.initial_white_win

    def s(self, seconds: float) -> int:
        return max(1, round(seconds * self.fps))

    def move_number(self, ply: int) -> str:
        """Notation prefix for the move played at ``ply`` ("15." / "15…")."""
        board = self.boards[ply - 1]
        return f"{board.fullmove_number}." if board.turn == chess.WHITE else f"{board.fullmove_number}…"

    @staticmethod
    def player(side: SideSummary) -> str:
        return f"{side.name} ({side.elo})" if side.elo else side.name

    # -- static layers --------------------------------------------------------------------------------
    def _background(self) -> Image.Image:
        lay = self.layout
        # A soft glow behind the board, computed at 1/8 resolution and upscaled (deterministic).
        small = Image.new("L", (lay.width // 8, lay.height // 8), 0)
        bx, by, bsize = lay.board
        cx, cy = (bx + bsize / 2) / 8, (by + bsize / 2) / 8
        radius = max(lay.width, lay.height) / 8 * 0.75
        small.putdata([
            round(max(0.0, 1.0 - math.hypot(xx - cx, yy - cy) / radius) ** 2 * 255)
            for yy in range(small.height) for xx in range(small.width)
        ])
        glow = small.resize((lay.width, lay.height), Image.Resampling.BICUBIC)
        return Image.composite(
            Image.new("RGB", (lay.width, lay.height), CANVAS), Image.new("RGB", (lay.width, lay.height), SUNKEN),
            glow,
        )

    def _draw_brand(self, draw: ImageDraw.ImageDraw, xy: tuple[int, int], size: int) -> None:
        font = self.fonts.get("sans", size, 700)
        x, y = xy
        r = round(size * 0.42)
        draw.ellipse((x, y + 2, x + 2 * r, y + 2 + 2 * r), outline=ACCENT, width=max(2, r // 3))
        draw.text((x + 3 * r, y + r + 2), "ChessLens", font=font, fill=SECONDARY, anchor="lm")

    def _draw_chrome(self) -> Image.Image:
        lay = self.layout
        image = self._background_img.copy()
        draw = ImageDraw.Draw(image)
        x, y, w, h = lay.header
        title = fit_text(self.fonts, self.data.title, "serif", 560, lay.fs(50), lay.fs(30),
                         (w, round(h * 0.56)), leading=1.12)
        y_end = draw_lines(draw, (x, y), title, PRIMARY)
        sub_font = self.fonts.get("sans", lay.fs(24), 450)
        players = f"{self.player(self.data.white)}  vs  {self.player(self.data.black)}"
        draw.text((x, y_end + lay.fs(8)), ellipsize(players, sub_font, w), font=sub_font, fill=SECONDARY)
        if self.data.subtitle and h > lay.fs(120):
            meta_font = self.fonts.get("sans", lay.fs(20), 450)
            draw.text((x, y_end + lay.fs(8) + round(lay.fs(24) * 1.45)),
                      ellipsize(self.data.subtitle, meta_font, w), font=meta_font, fill=MUTED)
        bx, by, bsize = lay.board
        draw.rectangle((bx - 3, by - 3, bx + bsize + 2, by + bsize + 2), outline=CONTROL, width=3)
        self._draw_brand(draw, lay.brand, lay.fs(18))
        return image

    def _graph_points(self, w: int, h: int) -> list[tuple[float, float]]:
        pad = max(6, h // 14)
        n = max(1, len(self.data.moves))
        values = [self.data.initial_white_win] + [m.white_win for m in self.data.moves]
        return [(i / n * (w - 1), pad + (1 - v / 100) * (h - 2 * pad)) for i, v in enumerate(values)]

    def _draw_graph_layers(self) -> tuple[Image.Image, Image.Image]:
        _, _, w, h = self.layout.graph
        empty = rounded_panel((w, h), 14, with_alpha(CHART_BLACK_FILL, 255), with_alpha(HAIRLINE, 255))
        mid = h // 2
        ImageDraw.Draw(empty).line((10, mid, w - 10, mid), fill=with_alpha(CHART_GRID, 255), width=1)
        factor = 2
        area = Image.new("RGBA", (w * factor, h * factor), (0, 0, 0, 0))
        points = [(px * factor, py * factor) for px, py in self._graph_points(w, h)]
        draw = ImageDraw.Draw(area)
        draw.polygon([(0, h * factor), *points, ((w - 1) * factor, h * factor)], fill=with_alpha(CHART_WHITE_FILL, 255))
        draw.line(points, fill=with_alpha(CHART_LINE, 255), width=3, joint="curve")
        area = area.resize((w, h), Image.Resampling.LANCZOS)
        # Clip the area to the panel's rounded corners.
        corner_mask = rounded_panel((w, h), 14, (255, 255, 255, 255)).getchannel("A")
        area.putalpha(Image.composite(area.getchannel("A"), Image.new("L", (w, h), 0), corner_mask))
        full = empty.copy()
        full.alpha_composite(area)
        ImageDraw.Draw(full).line((10, mid, w - 10, mid), fill=with_alpha(CHART_BASELINE, 255), width=1)
        return full, empty

    # -- per-frame components -------------------------------------------------------------------------
    def _graph(self, cursor: float) -> Image.Image:
        """Graph revealed up to ``cursor`` (a fractional ply), featured moments marked, cursor line."""
        _, _, w, h = self.layout.graph
        n = max(1, len(self.data.moves))
        reveal = max(0, min(w, round(cursor / n * (w - 1))))
        image = self._graph_empty.copy()
        if reveal > 0:
            image.paste(self._graph_full.crop((0, 0, reveal, h)), (0, 0))
        draw = ImageDraw.Draw(image)
        points = self._graph_points(w, h)
        r = max(4, round(h * 0.035))
        for ply in sorted(self.featured):
            if ply <= cursor + 1e-6 and ply < len(points):
                px, py = points[ply]
                color = moment_color(self.moments[ply]) if ply in self.moments else ACCENT
                draw.ellipse((px - r, py - r, px + r, py + r), fill=color, outline=CHART_RING, width=2)
        cx = min(w - 2, max(1, reveal))
        draw.line((cx, 6, cx, h - 6), fill=with_alpha(CHART_CURSOR, 255), width=2)
        return image

    def _bar(self, white_win: float) -> Image.Image:
        _, _, w, h = self.layout.bar
        white_h = round(h * min(100.0, max(0.0, white_win)) / 100)
        image = Image.new("RGB", (w, h), CHART_BLACK_FILL)
        draw = ImageDraw.Draw(image)
        if white_h:
            if self.data.orientation_white:
                draw.rectangle((0, h - white_h, w - 1, h - 1), fill=CHART_WHITE_FILL)
            else:
                draw.rectangle((0, 0, w - 1, white_h - 1), fill=CHART_WHITE_FILL)
        draw.line((0, h // 2, w, h // 2), fill=CHART_BASELINE, width=2)
        return image

    def _card(self, ply: int, moment: Moment | None = None) -> Image.Image:
        key = ("card", ply, moment is not None)
        if key in self._cache:
            return self._cache[key]
        lay = self.layout
        _, _, w, h = lay.card
        image = rounded_panel((w, h), 16, with_alpha(SURFACE, 245), with_alpha(HAIRLINE, 255))
        draw = ImageDraw.Draw(image)
        pad = lay.fs(26)
        point = self.move(ply)
        stacked = w < 400  # square layout: narrow card, stack the information
        if point is None:
            font = self.fonts.get("sans", lay.fs(28), 600)
            draw.text((pad, h / 2), "Starting position", font=font, fill=SECONDARY, anchor="lm")
        else:
            number = self.move_number(ply)
            num_font = self.fonts.get("mono", lay.fs(28), 500)
            san_font = self.fonts.get("mono", lay.fs(52), 700)
            base_y = pad + lay.fs(30) if stacked else h / 2
            draw.text((pad, base_y), number, font=num_font, fill=MUTED, anchor="lm")
            draw.text((pad + text_width(num_font, number) + lay.fs(10), base_y), point.san, font=san_font,
                      fill=PRIMARY, anchor="lm")
            chip: Image.Image | None = None
            if moment is not None:
                chip = pill(self.fonts, moment_label(moment), moment_color(moment), lay.fs(20), solid=True)
            elif point.classification:
                chip = pill(self.fonts, CLASS_LABELS.get(point.classification, point.classification),
                            CLASS_COLORS.get(point.classification, MUTED), lay.fs(20))
            eval_font = self.fonts.get("mono", lay.fs(30), 600)
            if stacked:
                if chip is not None:
                    image.alpha_composite(chip, (pad, round(base_y + lay.fs(40))))
                draw.text((pad, h - pad), point.eval_label, font=eval_font, fill=SECONDARY, anchor="ld")
            else:
                ex = w - pad
                draw.text((ex, h / 2), point.eval_label, font=eval_font, fill=SECONDARY, anchor="rm")
                if chip is not None:
                    cx = round(ex - text_width(eval_font, point.eval_label) - lay.fs(22) - chip.width)
                    image.alpha_composite(chip, (cx, round(h / 2 - chip.height / 2)))
        self._cache[key] = image
        return image

    def _ticker(self, ply: int) -> Image.Image:
        """Recent moves with the current one highlighted (text area, during playback)."""
        key = ("ticker", ply)
        if key in self._cache:
            return self._cache[key]
        lay = self.layout
        _, _, w, h = lay.text
        image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        draw.text((0, 0), "MOVES", font=self.fonts.get("sans", lay.fs(18), 650), fill=MUTED)
        font = self.fonts.get("mono", lay.fs(28), 500)
        line_h = round(lay.fs(28) * 1.6)
        top = lay.fs(40)
        rows = max(1, (h - top) // line_h)
        groups: list[list[tuple[int, str]]] = []  # one row per full move: [(ply, token)]
        for p in range(1, ply + 1):
            board = self.boards[p - 1]
            if board.turn == chess.WHITE or not groups:
                groups.append([])
            groups[-1].append((p, self.data.moves[p - 1].san))
        y = top
        for group in groups[-rows:]:
            first_ply = group[0][0]
            number = self.move_number(first_ply)
            draw.text((0, y), number, font=font, fill=MUTED)
            x = round(text_width(font, "000. "))
            for p, san in group:
                moment = self.moments.get(p)
                color = moment_color(moment) if moment else (ACCENT_INK if p == ply else SECONDARY)
                tw = text_width(font, san)
                if p == ply:
                    draw.rounded_rectangle((x - 8, y - 4, x + tw + 8, y + lay.fs(28) + 8), radius=8,
                                           fill=with_alpha(RAISED, 255))
                draw.text((x, y), san, font=font, fill=color)
                x += round(text_width(font, "Qxe8+=Q "))
            y += line_h
        self._cache[key] = image
        return image

    def _game_frame(
        self, board_img: Image.Image, white_win: float, cursor: float, card: Image.Image,
        text_img: Image.Image | None, text_alpha: float = 1.0,
    ) -> Image.Image:
        lay = self.layout
        frame = self._chrome.copy()
        frame.paste(board_img, lay.board[:2])
        frame.paste(self._bar(white_win), lay.bar[:2])
        frame.paste(card, lay.card[:2], card)
        graph = self._graph(cursor)
        frame.paste(graph, lay.graph[:2], graph)
        if text_img is not None and text_alpha > 0:
            text_img = with_opacity(text_img, text_alpha)
            frame.paste(text_img, lay.text[:2], text_img)
        return frame

    def _move_highlights(self, ply: int, color: RGB | None = None, alpha: int = 120) -> tuple[Highlight, ...]:
        """The move's two squares in the board's last-move colours, or tinted with a featured moment's colour."""
        point = self.move(ply)
        if point is None:
            return ()
        move = chess.Move.from_uci(point.uci)
        squares = (move.from_square, move.to_square)
        if color is None:
            return tuple((square, with_alpha(last_move_color(square), 255)) for square in squares)
        return tuple((square, with_alpha(color, alpha)) for square in squares)

    def _board_at(self, ply: int, arrows: tuple[Arrow, ...] = ()) -> Image.Image:
        moment = self.moments.get(ply)
        point = self.move(ply)
        if moment is not None and point is not None:
            color = moment_color(moment)
            return self.painter.position(
                self.boards[ply], self._move_highlights(ply, color), arrows,
                (chess.Move.from_uci(point.uci).to_square, moment_symbol(moment), color),
            )
        return self.painter.position(self.boards[ply], self._move_highlights(ply), arrows)

    # -- segments -------------------------------------------------------------------------------------
    def frames(self) -> Iterator[Image.Image]:
        for segment in self.plan.segments:
            yield from getattr(self, f"_seg_{segment.kind}")(segment)

    def _fade(self, frame: Image.Image, alpha: float) -> Image.Image:
        if alpha >= 1.0:
            return frame
        return Image.blend(Image.new("RGB", frame.size, SUNKEN), frame, max(0.0, alpha))

    def _seg_title(self, seg: Segment) -> Iterator[Image.Image]:
        card = self._title_card()
        fade = self.s(0.5)
        for i in range(seg.frames):  # no fade-in: the first frame doubles as the video's poster/thumbnail
            yield self._fade(card, min(1.0, (seg.frames - i) / fade))

    def _title_card(self) -> Image.Image:
        lay = self.layout
        image = self._background_img.copy()
        draw = ImageDraw.Draw(image)
        w = round(lay.width * (0.78 if lay.width > lay.height else 0.84))
        x = (lay.width - w) // 2
        cy = lay.height // 2
        self._draw_brand(draw, (x, cy - lay.fs(250)), lay.fs(26))
        title = fit_text(self.fonts, self.data.title, "serif", 600, lay.fs(92), lay.fs(48), (w, lay.fs(210)),
                         leading=1.08)
        y = draw_lines(draw, (x, cy - lay.fs(180)), title, PRIMARY) + lay.fs(24)
        font = self.fonts.get("sans", lay.fs(34), 500)
        players = f"{self.player(self.data.white)}  vs  {self.player(self.data.black)}"
        for line in wrap(players, font, w)[:2]:
            draw.text((x, y), line, font=font, fill=SECONDARY)
            y += round(lay.fs(34) * 1.4)
        y += lay.fs(20)
        if self.data.subtitle:
            meta = self.fonts.get("sans", lay.fs(26), 450)
            draw.text((x, y), ellipsize(self.data.subtitle, meta, w), font=meta, fill=MUTED)
            y += round(lay.fs(26) * 1.6)
        chip = pill(self.fonts, self.data.result, ACCENT, lay.fs(24))
        image.paste(chip, (x, y + lay.fs(12)), chip)
        n = len(self.plan.moments)
        note_font = self.fonts.get("sans", lay.fs(22), 450)
        note = (
            f"{len(self.data.moves)} half-moves analysed · {n} key moment{'s' if n != 1 else ''} · "
            f"{self.data.credit}"
        )
        draw.text((x, lay.height - lay.fs(90)), ellipsize(note, note_font, w), font=note_font, fill=MUTED)
        return image

    def _seg_move(self, seg: Segment) -> Iterator[Image.Image]:
        ply = seg.ply
        point = self.move(ply)
        assert point is not None
        move = chess.Move.from_uci(point.uci)
        anim = move_anim(self.boards[ply - 1], move)
        from_hl = ((move.from_square, with_alpha(last_move_color(move.from_square), 255)),)
        win0, win1 = self.white_win(ply - 1), self.white_win(ply)
        card, ticker, final = self._card(ply), self._ticker(ply), self._board_at(ply)
        anim_frames = max(1, seg.anim_frames)
        for i in range(seg.frames):
            if i < anim_frames - 1:
                t = (i + 1) / anim_frames
                e = ease(t)
                yield self._game_frame(self.painter.animate(anim, t, from_hl), win0 + (win1 - win0) * e,
                                       ply - 1 + e, card, ticker)
            else:
                yield self._game_frame(final, win1, ply, card, ticker)
        self._last_board = final

    def _seg_cut(self, seg: Segment) -> Iterator[Image.Image]:
        start_ply = max(0, seg.ply - seg.skipped)
        old, new = self._board_at(start_ply), self._board_at(seg.ply)
        card, ticker = self._card(seg.ply), self._ticker(seg.ply)
        lay = self.layout
        label = pill(self.fonts, f"{seg.skipped} half-moves later", ACCENT, lay.fs(26), solid=True)
        bsize = lay.board[2]
        win0, win1 = self.white_win(start_ply), self.white_win(seg.ply)
        for i in range(seg.frames):
            t = ease((i + 1) / seg.frames)
            board_img = Image.blend(old, new, t)
            board_img.paste(label, ((bsize - label.width) // 2, (bsize - label.height) // 2), label)
            yield self._game_frame(board_img, win0 + (win1 - win0) * t, start_ply + (seg.ply - start_ply) * t,
                                   card, ticker)
        self._last_board = new

    def _moment_panel(self, moment: Moment) -> Image.Image:
        key = ("moment", moment.ply)
        if key in self._cache:
            return self._cache[key]
        lay = self.layout
        _, _, w, h = lay.text
        image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        chip = pill(self.fonts, moment_label(moment).upper(), moment_color(moment), lay.fs(22), solid=True)
        image.alpha_composite(chip, (0, 0))
        draw.text((chip.width + lay.fs(16), chip.height / 2), moment.move_label,
                  font=self.fonts.get("mono", lay.fs(26), 600), fill=PRIMARY, anchor="lm")
        y = chip.height + lay.fs(20)
        head = fit_text(self.fonts, moment.headline, "serif", 560, lay.fs(46), lay.fs(28), (w, round(h * 0.4)),
                        leading=1.15)
        y = draw_lines(draw, (0, y), head, PRIMARY) + lay.fs(12)
        font = self.fonts.get("sans", lay.fs(26), 450)
        draw.text((0, y), ellipsize(f"Evaluation {moment.eval_before} → {moment.eval_after} (White's view)", font, w),
                  font=font, fill=SECONDARY)
        y += round(lay.fs(26) * 1.5)
        if moment.win_loss >= 1:
            mover = "Black" if "…" in moment.move_label else "White"
            loss = f"{mover}'s winning chances fell by {moment.win_loss:.0f} percentage points."
            for line in wrap(loss, font, w)[:2]:
                if y + lay.fs(26) > h:
                    break
                draw.text((0, y), line, font=font, fill=MUTED)
                y += round(lay.fs(26) * 1.4)
        self._cache[key] = image
        return image

    def _seg_moment(self, seg: Segment) -> Iterator[Image.Image]:
        moment = seg.moment
        assert moment is not None
        plain = self._board_at(seg.ply)
        with_reply = plain
        if moment.reply is not None and moment.reply.uci:
            first = chess.Move.from_uci(moment.reply.uci[0])
            with_reply = self._board_at(seg.ply, ((first.from_square, first.to_square, REPLY_ARROW_COLOR),))
        card, panel = self._card(seg.ply, moment), self._moment_panel(moment)
        win = self.white_win(seg.ply)
        fade = self.s(0.35)
        for i in range(seg.frames):
            board_img = with_reply if i >= seg.frames * 0.4 else plain
            yield self._game_frame(board_img, win, seg.ply, card, panel, min(1.0, (i + 1) / fade))
        self._last_board = with_reply

    def _explain_page(self, moment: Moment, index: int) -> Image.Image:
        key = ("explain", moment.ply, index)
        if key in self._cache:
            return self._cache[key]
        lay = self.layout
        _, _, w, h = lay.text
        image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        title, text = moment.sections[index]
        draw.text((0, 0), f"{moment.move_label}  ·  {moment_label(moment).upper()}",
                  font=self.fonts.get("sans", lay.fs(18), 650), fill=moment_color(moment))
        title_font = self.fonts.get("serif", lay.fs(36), 600)
        draw.text((0, lay.fs(28)), ellipsize(title, title_font, w), font=title_font, fill=ACCENT_INK)
        foot_h = lay.fs(36)
        top = lay.fs(28) + round(lay.fs(36) * 1.4)
        body = fit_text(self.fonts, text, "sans", 450, lay.fs(28), lay.fs(18), (w, h - top - foot_h))
        draw_lines(draw, (0, top), body, PRIMARY)
        source = (
            "AI coach · moves and numbers checked against Stockfish" if moment.source == "ai" and moment.checked
            else "Engine-based explanation built from the Stockfish analysis"
        )
        foot = self.fonts.get("sans", lay.fs(17), 450)
        step = lay.fs(18)
        dots_w = len(moment.sections) * step
        draw.text((0, h - lay.fs(4)), ellipsize(source, foot, w - dots_w - 20), font=foot, fill=MUTED, anchor="ld")
        r = lay.fs(5)
        for i in range(len(moment.sections)):
            cx, cy = w - dots_w + i * step + r, h - lay.fs(12)
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=ACCENT if i == index else CONTROL)
        self._cache[key] = image
        return image

    def _seg_explain(self, seg: Segment) -> Iterator[Image.Image]:
        moment = seg.moment
        assert moment is not None and moment.sections
        weights = [max(8, len(text.split())) for _, text in moment.sections]
        total, acc, bounds = sum(weights), 0, []
        for weight in weights:
            acc += weight
            bounds.append(round(seg.frames * acc / total))
        card = self._card(seg.ply, moment)
        board_img = self._last_board or self._board_at(seg.ply)
        win = self.white_win(seg.ply)
        fade = self.s(0.3)
        start = 0
        for index, end in enumerate(bounds):
            page = self._explain_page(moment, index)
            for i in range(end - start):
                yield self._game_frame(board_img, win, seg.ply, card, page, min(1.0, (i + 1) / fade))
            start = end

    def _line_panel(self, moment: Moment, line: LineDemo, shown: int) -> Image.Image:
        key = ("line", moment.ply, line.kind, len(line.uci), shown)
        if key in self._cache:
            return self._cache[key]
        lay = self.layout
        _, _, w, h = lay.text
        image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        color = REPLY_LINE_COLOR if line.kind == "reply" else BEST_LINE_COLOR
        chip = pill(self.fonts, "THE ENGINE'S REPLY" if line.kind == "reply" else "BETTER WAS", color, lay.fs(20))
        image.alpha_composite(chip, (0, 0))
        caption = (
            f"Stockfish's best continuation after {moment.move_label}" if line.kind == "reply"
            else "Stockfish's top line instead of the game move"
        )
        sub = self.fonts.get("sans", lay.fs(22), 450)
        draw.text((0, chip.height + lay.fs(14)), ellipsize(caption, sub, w), font=sub, fill=MUTED)
        font = self.fonts.get("mono", lay.fs(36), 600)
        board = chess.Board(line.start_fen)
        x, y = 0, chip.height + lay.fs(64)
        line_h = round(lay.fs(36) * 1.5)
        for i, (uci, san) in enumerate(zip(line.uci, line.san, strict=False)):
            if board.turn == chess.WHITE:
                token = f"{board.fullmove_number}. {san}"
            else:
                token = f"{board.fullmove_number}… {san}" if i == 0 else san
            tw = text_width(font, token)
            if x and x + tw > w:
                x, y = 0, y + line_h
            fill = (PRIMARY if i == shown - 1 else SECONDARY) if i < shown else HAIRLINE
            draw.text((x, y), token, font=font, fill=fill)
            x += round(tw + text_width(font, "  "))
            board.push_uci(uci)
        self._cache[key] = image
        return image

    def _seg_line(self, seg: Segment) -> Iterator[Image.Image]:
        moment, line = seg.moment, seg.line
        assert moment is not None and line is not None
        color = REPLY_LINE_COLOR if line.kind == "reply" else BEST_LINE_COLOR
        boards = [chess.Board(line.start_fen)]
        moves: list[chess.Move] = []
        for uci in line.uci:
            move = chess.Move.from_uci(uci)
            if not boards[-1].is_legal(move):
                break
            moves.append(move)
            nxt = boards[-1].copy(stack=False)
            nxt.push(move)
            boards.append(nxt)
        card = self._card(seg.ply, moment)
        win = self.white_win(seg.ply)
        slot = max(2, seg.anim_frames)
        travel = max(1, min(slot - 1, self.s(0.42)))
        final_img = self.painter.position(boards[0])
        previous = self._last_board or final_img
        lead = self.s(0.25)  # crossfade from the game position into the line's starting position
        frame_no = 0
        for i, move in enumerate(moves):
            anim = move_anim(boards[i], move)
            from_hl = ((move.from_square, with_alpha(color, 90)),)
            final_img = self.painter.position(
                boards[i + 1], ((move.from_square, with_alpha(color, 110)), (move.to_square, with_alpha(color, 110)))
            )
            panel = self._line_panel(moment, line, i + 1)
            for j in range(slot):
                if frame_no >= seg.frames:
                    break
                board_img = self.painter.animate(anim, (j + 1) / travel, from_hl) if j < travel - 1 else final_img
                if i == 0 and frame_no < lead:
                    board_img = Image.blend(previous, board_img, (frame_no + 1) / lead)
                yield self._game_frame(board_img, win, seg.ply, card, panel)
                frame_no += 1
        panel = self._line_panel(moment, line, len(moves))
        while frame_no < seg.frames:
            yield self._game_frame(final_img, win, seg.ply, card, panel)
            frame_no += 1
        self._last_board = final_img

    def _seg_back(self, seg: Segment) -> Iterator[Image.Image]:
        target = self._board_at(seg.ply)
        start = self._last_board or target
        card, ticker = self._card(seg.ply), self._ticker(seg.ply)
        win = self.white_win(seg.ply)
        for i in range(seg.frames):
            yield self._game_frame(Image.blend(start, target, ease((i + 1) / seg.frames)), win, seg.ply, card, ticker)
        self._last_board = target

    def _seg_summary(self, seg: Segment) -> Iterator[Image.Image]:
        card = self._summary_card()
        fade_in, fade_out = self.s(0.6), self.s(0.6)
        for i in range(seg.frames):
            yield self._fade(card, min(1.0, (i + 1) / fade_in, (seg.frames - i) / fade_out))

    def _summary_card(self) -> Image.Image:
        lay = self.layout
        image = self._background_img.copy()
        draw = ImageDraw.Draw(image)
        portrait = lay.height > lay.width
        margin = round(lay.width * 0.08)
        w = lay.width - 2 * margin
        y = round(lay.height * (0.2 if portrait else 0.07))
        self._draw_brand(draw, (margin, y), lay.fs(22))
        y += lay.fs(54)
        draw.text((margin, y), "Game summary", font=self.fonts.get("serif", lay.fs(64), 600), fill=PRIMARY)
        y += round(lay.fs(64) * 1.25)
        sub = self.fonts.get("sans", lay.fs(26), 450)
        draw.text((margin, y), ellipsize(f"{self.data.title} · {self.data.result}", sub, w), font=sub, fill=MUTED)
        y += lay.fs(64)
        gap = lay.fs(28)
        col_w = (w - gap) // 2
        box_h = lay.fs(260)
        count_font = self.fonts.get("sans", lay.fs(21), 550)
        for i, side in enumerate((self.data.white, self.data.black)):
            x = margin + i * (col_w + gap)
            panel = rounded_panel((col_w, box_h), 18, with_alpha(SURFACE, 255), with_alpha(HAIRLINE, 255))
            image.paste(panel, (x, y), panel)
            pad = lay.fs(26)
            draw.text((x + pad, y + pad), "WHITE" if i == 0 else "BLACK",
                      font=self.fonts.get("sans", lay.fs(18), 650), fill=MUTED)
            name_font = self.fonts.get("sans", lay.fs(28), 600)
            draw.text((x + pad, y + pad + lay.fs(28)), ellipsize(self.player(side), name_font, col_w - 2 * pad),
                      font=name_font, fill=PRIMARY)
            acc_font = self.fonts.get("sans", lay.fs(58), 700)
            acc = f"{side.accuracy:.1f}%" if side.accuracy is not None else "—"
            acc_y = y + pad + lay.fs(76)
            draw.text((x + pad, acc_y), acc, font=acc_font, fill=ACCENT_INK)
            draw.text((x + pad + text_width(acc_font, acc) + lay.fs(12), acc_y + lay.fs(56)), "accuracy",
                      font=self.fonts.get("sans", lay.fs(18), 500), fill=MUTED, anchor="ls")
            cy, cx = acc_y + lay.fs(88), x + pad
            r = lay.fs(6)
            for cls in ("blunder", "mistake", "inaccuracy"):
                n = side.counts.get(cls, 0)
                text = f"{n} {CLASS_LABELS[cls].lower() if n == 1 else PLURALS[cls]}"
                item_w = round(2 * r + lay.fs(8) + text_width(count_font, text))
                if cx > x + pad and cx + item_w > x + col_w - pad:
                    cx, cy = x + pad, cy + lay.fs(32)
                draw.ellipse((cx, cy + lay.fs(13) - r, cx + 2 * r, cy + lay.fs(13) + r), fill=CLASS_COLORS[cls])
                draw.text((cx + 2 * r + lay.fs(8), cy), text, font=count_font, fill=SECONDARY)
                cx += item_w + lay.fs(22)
        y += box_h + lay.fs(48)
        bottom_limit = lay.height - lay.fs(130)
        if self.data.lessons and y + lay.fs(80) < bottom_limit:
            draw.text((margin, y), "TAKEAWAYS FROM THIS GAME", font=self.fonts.get("sans", lay.fs(20), 650),
                      fill=ACCENT)
            y += lay.fs(42)
            for lesson in self.data.lessons:
                room = bottom_limit - y
                if room < lay.fs(34):
                    break
                fitted = fit_text(self.fonts, lesson, "sans", 450, lay.fs(27), lay.fs(20), (w - lay.fs(30), room),
                                  leading=1.35)
                draw.ellipse((margin, y + lay.fs(12), margin + lay.fs(10), y + lay.fs(22)), fill=ACCENT)
                y = draw_lines(draw, (margin + lay.fs(30), y), fitted, SECONDARY) + lay.fs(16)
        foot = self.fonts.get("sans", lay.fs(19), 450)
        note = f"{self.data.credit}. Observations from a single game, not long-term trends."
        for i, line in enumerate(wrap(note, foot, w)[:2]):
            draw.text((margin, lay.height - lay.fs(84) + i * lay.fs(28)), line, font=foot, fill=MUTED)
        return image
