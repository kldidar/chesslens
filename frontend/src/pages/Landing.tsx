import { motion, useReducedMotion } from "motion/react";
import { BrainCircuit, Clapperboard, Crosshair, LineChart, ScanSearch, ShieldCheck } from "lucide-react";
import { ChessBoard } from "../components/board/ChessBoard";
import { Logo } from "../components/layout/Logo";
import { ButtonLink } from "../components/ui/Button";
import { useI18n } from "../i18n/context";
import { useMe } from "../lib/queries";

// Final position of the Opera Game (Morphy, Paris 1858) after 17. Rd8#.
const OPERA_FINAL_MOVE = "17. Rd8#"; // Notation reads the same in every language (ADR-0009).
const OPERA_FINAL = "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17";

const FEATURES = [
  { icon: ShieldCheck, id: "engine" },
  { icon: Crosshair, id: "mistake" },
  { icon: LineChart, id: "timeline" },
  { icon: ScanSearch, id: "explore" },
  { icon: BrainCircuit, id: "coach" },
  { icon: Clapperboard, id: "video" },
] as const;

const STEPS = [
  { n: "01", id: "import" },
  { n: "02", id: "analyse" },
  { n: "03", id: "understand" },
] as const;

export default function Landing() {
  const { t, rich } = useI18n();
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
        <nav className="flex items-center gap-2" aria-label={t("landing.account")}>
          {signedIn ? (
            <ButtonLink to="/dashboard" variant="secondary">
              {t("landing.openGames")}
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost">
                {t("landing.signIn")}
              </ButtonLink>
              <ButtonLink to="/register" variant="primary">
                {t("landing.getStarted")}
              </ButtonLink>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <motion.p {...rise(0)} className="eyebrow text-lens-400">
              {t("landing.eyebrow")}
            </motion.p>
            <motion.h1
              {...rise(0.05)}
              className="mt-4 font-display text-5xl leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl"
            >
              {rich("landing.headline", {
                accent: (chunks) => (
                  <>
                    <br />
                    <span className="text-lens-400">{chunks}</span>
                  </>
                ),
              })}
            </motion.h1>
            <motion.p {...rise(0.12)} className="mt-6 max-w-xl text-lg leading-relaxed text-fog-300">
              {t("landing.lead")}
            </motion.p>
            <motion.div {...rise(0.18)} className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={signedIn ? "/import" : "/register"} variant="primary" size="lg">
                {t("landing.analyse")}
              </ButtonLink>
              {!signedIn && (
                <ButtonLink to="/login" variant="secondary" size="lg">
                  {t("landing.haveAccount")}
                </ButtonLink>
              )}
            </motion.div>
            <p className="mt-6 text-sm text-fog-500">{t("landing.privacy")}</p>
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
                  {t("landing.boardCaption")} · <span className="font-mono text-fog-100">{OPERA_FINAL_MOVE}</span>
                </span>
                <span className="rounded-full bg-q-best/10 px-2 py-0.5 text-xs font-semibold text-q-best">
                  {t("landing.checkmate")}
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
                <h2 className="mt-2 font-display text-2xl">{t(`landing.step.${s.id}.title`)}</h2>
                <p className="mt-2 text-fog-300">{t(`landing.step.${s.id}.body`)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <h2 className="max-w-2xl font-display text-4xl leading-tight">{t("landing.features.title")}</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, id }) => (
              <li key={id} className="card p-6">
                <Icon size={22} className="text-lens-400" aria-hidden />
                <h3 className="mt-4 font-semibold">{t(`landing.feature.${id}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fog-300">{t(`landing.feature.${id}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs text-fog-500 sm:px-8">
          <span>{t("landing.footer.tagline")}</span>
          <span>{t("landing.footer.credits")}</span>
        </div>
      </footer>
    </div>
  );
}
