import { motion, useReducedMotion } from "motion/react";
import { BrainCircuit, Clapperboard, Crosshair, LineChart, ScanSearch, ShieldCheck } from "lucide-react";
import { ARROW } from "../components/analysis/decorations";
import { ChessBoard } from "../components/board/ChessBoard";
import { Logo } from "../components/layout/Logo";
import { Badge } from "../components/ui/Badge";
import { ButtonLink } from "../components/ui/Button";
import { useI18n } from "../i18n/context";
import { useMe } from "../lib/queries";
import { BOARD, DURATION_MS } from "../styles/tokens.gen";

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
          transition: { duration: DURATION_MS.slow / 1000, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav className="flex items-center gap-2" aria-label={t("landing.account")}>
          {signedIn ? (
            <ButtonLink to="/dashboard" variant="secondary">
              {t("landing.openGames")}
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="quiet">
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
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-10 pb-20 sm:px-6 lg:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <motion.h1 {...rise(0)} className="text-display text-balance lg:text-display-lg">
              {rich("landing.headline", {
                accent: (chunks) => (
                  <>
                    <br />
                    <span className="text-accent-ink">{chunks}</span>
                  </>
                ),
              })}
            </motion.h1>
            <motion.p {...rise(0.08)} className="mt-6 max-w-xl font-prose text-lead-sm text-secondary sm:text-lead">
              {t("landing.lead")}
            </motion.p>
            <motion.div {...rise(0.14)} className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={signedIn ? "/import" : "/register"} variant="primary" size="lg">
                {t("landing.analyse")}
              </ButtonLink>
              {!signedIn && (
                <ButtonLink to="/login" variant="secondary" size="lg">
                  {t("landing.haveAccount")}
                </ButtonLink>
              )}
            </motion.div>
            <p className="mt-6 text-body-ui text-muted">{t("landing.privacy")}</p>
          </div>

          <motion.figure
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: DURATION_MS.slow / 1000, ease: [0.16, 1, 0.3, 1] }}
            className="relative mx-auto w-full max-w-[520px]"
          >
            <div className="panel p-3 sm:p-4">
              <ChessBoard
                id="landing"
                fen={OPERA_FINAL}
                orientation="white"
                theme="walnut"
                arrows={[{ startSquare: "d1", endSquare: "d8", color: ARROW.best }]}
                squareStyles={{ e8: { background: BOARD["check-light"] } }}
              />
              <figcaption className="mt-3 flex items-center justify-between px-1 text-body-ui">
                <span className="text-secondary">
                  {t("landing.boardCaption")} · <span className="font-mono text-primary">{OPERA_FINAL_MOVE}</span>
                </span>
                <Badge tone="accent">{t("landing.checkmate")}</Badge>
              </figcaption>
            </div>
          </motion.figure>
        </section>

        <section className="border-y border-hairline bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:px-8 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n}>
                <p className="font-mono text-body-ui text-accent-ink">{s.n}</p>
                <h2 className="mt-2 text-title">{t(`landing.step.${s.id}.title`)}</h2>
                <p className="mt-2 text-secondary">{t(`landing.step.${s.id}.body`)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <h2 className="max-w-2xl text-page-title text-balance sm:text-display">{t("landing.features.title")}</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, id }) => (
              <li key={id} className="panel p-6">
                <Icon size={22} className="text-accent-ink" aria-hidden />
                <h3 className="mt-4 text-title-sm">{t(`landing.feature.${id}.title`)}</h3>
                <p className="mt-2 text-body-ui text-secondary">{t(`landing.feature.${id}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-caption text-muted sm:px-6 lg:px-8">
          <span>{t("landing.footer.tagline")}</span>
          <span>{t("landing.footer.credits")}</span>
        </div>
      </footer>
    </div>
  );
}
