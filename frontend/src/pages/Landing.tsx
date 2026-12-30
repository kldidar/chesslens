import { motion, useReducedMotion } from "motion/react";
import { BrainCircuit, Clapperboard, Crosshair, LineChart, ScanSearch, ShieldCheck } from "lucide-react";
import { ChessBoard } from "../components/board/ChessBoard";
import { Logo } from "../components/layout/Logo";
import { ButtonLink } from "../components/ui/Button";
import { useMe } from "../lib/queries";

// Final position of the Opera Game (Morphy, Paris 1858) after 17. Rd8#.
const OPERA_FINAL = "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Engine-verified, never guessed",
    body: "Stockfish evaluates every position. Mistakes, best moves and accuracy come from the engine — with mate scores handled as mates.",
  },
  {
    icon: Crosshair,
    title: "See the mistake, not just the number",
    body: "Compare what you played with what the engine wanted, then see the opponent's strongest reply drawn on the board.",
  },
  {
    icon: LineChart,
    title: "One timeline, perfectly in sync",
    body: "Board, move list and evaluation graph move together. Click the graph to jump to the moment the game turned.",
  },
  {
    icon: ScanSearch,
    title: "Explore any idea",
    body: "Drag a piece to try your own line. Stockfish evaluates the new position on the spot.",
  },
  {
    icon: BrainCircuit,
    title: "A coach grounded in facts",
    body: "Explanations are written from engine data and checked against it. Illegal or unsupported claims are rejected.",
  },
  {
    icon: Clapperboard,
    title: "Your game as a film",
    body: "Render a real MP4 recap of the key moments — widescreen, vertical or square — ready to share.",
  },
];

const STEPS = [
  { n: "01", title: "Import", body: "Paste a PGN or drop a file from Lichess, Chess.com or any chess program." },
  {
    n: "02",
    title: "Analyse",
    body: "Stockfish evaluates each position. Progress is real, and you can cancel any time.",
  },
  { n: "03", title: "Understand", body: "Jump between key moments, compare lines and learn why a move mattered." },
];

export default function Landing() {
  const me = useMe();
  const reduce = useReducedMotion();
  const signedIn = Boolean(me.data);
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-2" aria-label="Account">
          {signedIn ? (
            <ButtonLink to="/dashboard" variant="secondary">
              Open your games
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost">
                Sign in
              </ButtonLink>
              <ButtonLink to="/register" variant="primary">
                Get started
              </ButtonLink>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <motion.p {...rise(0)} className="eyebrow text-lens-400">
              Chess game analysis
            </motion.p>
            <motion.h1
              {...rise(0.05)}
              className="mt-4 font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl"
            >
              See beyond
              <br />
              <span className="text-lens-400">the moves.</span>
            </motion.h1>
            <motion.p {...rise(0.12)} className="mt-6 max-w-xl text-lg leading-relaxed text-fog-300">
              ChessLens turns a PGN into an engine-verified story of your game: where it turned, what you missed, and
              what the strongest continuation really was.
            </motion.p>
            <motion.div {...rise(0.18)} className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={signedIn ? "/import" : "/register"} variant="primary" size="lg">
                Analyse a game
              </ButtonLink>
              {!signedIn && (
                <ButtonLink to="/login" variant="secondary" size="lg">
                  I have an account
                </ButtonLink>
              )}
            </motion.div>
            <p className="mt-6 text-sm text-fog-500">
              Free and private by default. Nothing is shared unless you choose to.
            </p>
          </div>

          <motion.figure
            initial={reduce ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="relative mx-auto w-full max-w-[520px]"
          >
            <div
              className="absolute -inset-6 -z-10 rounded-[2rem] bg-[radial-gradient(closest-side,rgb(226_166_59/0.18),transparent)]"
              aria-hidden
            />
            <div className="card p-3 sm:p-4">
              <ChessBoard
                id="landing"
                fen={OPERA_FINAL}
                orientation="white"
                theme="walnut"
                arrows={[{ startSquare: "d1", endSquare: "d8", color: "rgba(63, 191, 143, 0.85)" }]}
                squareStyles={{
                  e8: {
                    backgroundImage:
                      "radial-gradient(circle, rgba(239,79,86,0.9) 0%, rgba(239,79,86,0.4) 45%, transparent 75%)",
                  },
                }}
              />
              <figcaption className="mt-3 flex items-center justify-between px-1 text-sm">
                <span className="text-fog-300">
                  Morphy, Paris 1858 · <span className="font-mono text-fog-100">17. Rd8#</span>
                </span>
                <span className="rounded-full bg-q-best/10 px-2 py-0.5 text-xs font-semibold text-q-best">
                  Checkmate
                </span>
              </figcaption>
            </div>
          </motion.figure>
        </section>

        <section className="border-y border-white/[0.06] bg-ink-850/40">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n}>
                <p className="font-mono text-sm text-lens-400">{s.n}</p>
                <h2 className="mt-2 font-display text-2xl">{s.title}</h2>
                <p className="mt-2 text-fog-300">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <h2 className="max-w-2xl font-display text-4xl leading-tight">
            Built for players who want the truth about their games.
          </h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="card p-6">
                <Icon size={22} className="text-lens-400" aria-hidden />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fog-300">{body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs text-fog-500 sm:px-8">
          <span>ChessLens — see beyond the moves.</span>
          <span>Analysis by Stockfish (GPL-3.0) · Pieces by Colin M.L. Burnett</span>
        </div>
      </footer>
    </div>
  );
}
