"""Hand-checked PGN fixtures used across the test-suite."""

# Blackburne–Shilling trap: White's 4.Nxe5? and 5.Nxf7?? are punished; ends in mate by Black.
SHILLING_TRAP = """[Event "Casual Game"]
[Site "London"]
[Date "2024.03.09"]
[White "Alice"]
[Black "Bob"]
[WhiteElo "1450"]
[BlackElo "1500"]
[Result "0-1"]

1. e4 {[%clk 0:05:00]} e5 {[%clk 0:05:00]} 2. Nf3 {[%clk 0:04:58]} Nc6 {[%clk 0:04:57]}
3. Bc4 {[%clk 0:04:55]} Nd4 {[%clk 0:04:50]} 4. Nxe5 {[%clk 0:04:40]} Qg5 {[%clk 0:04:45]}
5. Nxf7 {[%clk 0:04:30]} Qxg2 {[%clk 0:04:40]} 6. Rf1 {[%clk 0:04:20]} Qxe4+ {[%clk 0:04:35]}
7. Be2 {[%clk 0:04:10]} Nf3# {[%clk 0:04:30]} 0-1
"""

# Morphy's Opera Game (1858) — public domain.
OPERA_GAME = """[Event "Paris"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]
[ECO "C41"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0
"""

# Sam Loyd's 10-move stalemate.
LOYD_STALEMATE = """[Event "Composition"]
[White "Loyd"]
[Black "Stalemate"]
[Result "1/2-1/2"]

1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3
8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6 1/2-1/2
"""

EN_PASSANT = """[White "EP"]
[Black "Test"]
[Result "*"]
[SetUp "1"]
[FEN "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3"]

3. exf6 *
"""

CASTLING = """[White "Castle"]
[Black "Test"]
[Result "*"]
[SetUp "1"]
[FEN "r3k2r/pppqbppp/2np1n2/4p3/4P3/2NP1N2/PPPQBPPP/R3K2R w KQkq - 0 1"]

1. O-O O-O-O 2. a3 Kb8 *
"""

UNDERPROMOTION = """[White "Promo"]
[Black "Test"]
[Result "*"]
[SetUp "1"]
[FEN "8/P6k/8/8/8/8/8/K7 w - - 0 1"]

1. a8=N Kg6 *
"""

THREEFOLD = """[White "Repeat"]
[Black "Test"]
[Result "1/2-1/2"]

1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2
"""

ILLEGAL_MOVE = """[Event "Broken"]
[White "A"]
[Black "B"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. Ke3 Nf6 6. Qh8 *
"""

CHESS960 = """[Event "Fischer Random"]
[White "C"]
[Black "D"]
[Variant "Chess960"]
[SetUp "1"]
[FEN "bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9"]
[Result "*"]

9. g3 *
"""

MULTI = "\n\n".join([SHILLING_TRAP, ILLEGAL_MOVE, CHESS960, OPERA_GAME])


def in_round(pgn: str, number: int) -> str:
    """The same moves as another round's game. One user holds one copy of a game (ADR-0020), so a test that
    needs two games with these moves gives the second its own round, as a real event would."""
    return pgn.replace("]\n\n", f']\n[Round "{number}"]\n\n', 1)
