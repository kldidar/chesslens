import { GraduationCap, RefreshCw, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useI18n, type I18n } from "../../i18n/context";
import { knownKey } from "../../i18n/labels";
import { useCoachStatus, useExplanation, useMe, useRequestExplanation } from "../../lib/queries";
import type { CoachExplanation, ExplanationLevel } from "../../lib/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { InlineError, Skeleton, Spinner } from "../ui/Feedback";
import { Segmented } from "../ui/Segmented";

const LEVELS = ["beginner", "intermediate", "advanced"] as const satisfies readonly ExplanationLevel[];

const SECTIONS = ["what_happened", "why_mistake", "what_to_play", "overlooked", "how_to_improve"] as const;

/** Why the deterministic explainer was used, in the interface language. The server's English is not shown. */
function fallbackText(reason: string, t: I18n["t"]): string {
  return t(knownKey(`coach.fallback.${reason}`) ?? "coach.fallback.provider");
}

/** The server names difficulty by level ("Beginner"); the label follows the interface language. */
const DIFFICULTY_LEVEL = { Beginner: "beginner", Intermediate: "intermediate", Advanced: "advanced" } as const;

// Same move shapes the server validator checks: piece moves, captures, promotions, castling.
const MOVE_TOKEN =
  /([KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h]x[a-h][1-8](?:=[QRBN])?[+#]?|[a-h][18]=[QRBN][+#]?|O-O(?:-O)?[+#]?)/g;

/** Renders prose with chess moves set in the mono face so they read as notation, not words. */
export function Notation({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(MOVE_TOKEN)) {
    const index = match.index;
    const before = text[index - 1];
    if (before && /[\w-]/.test(before)) continue;
    if (index > last) parts.push(text.slice(last, index));
    parts.push(
      <span key={index} className="font-mono text-[0.92em] text-lens-300">
        {match[0]}
      </span>,
    );
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function TrustNote({
  explanation,
  aiConfigured,
}: {
  explanation: Omit<CoachExplanation, "id">;
  aiConfigured: boolean;
}) {
  const { t } = useI18n();
  const { checks } = explanation;
  const counted = checks.moves + checks.lines + checks.numbers > 0;
  const reason = explanation.fallback_reason;
  return (
    <div className="mt-4 space-y-2 border-t border-white/5 pt-3 text-xs text-fog-400">
      {explanation.engine_checked ? (
        <p className="flex gap-2">
          <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-q-best" aria-hidden />
          <span>
            {counted
              ? t("coach.checkedCounts", {
                  moves: t("coach.count.moves", { count: checks.moves }),
                  lines: t("coach.count.lines", { count: checks.lines }),
                  numbers: t("coach.count.numbers", { count: checks.numbers }),
                })
              : t("coach.checked")}
            {explanation.source === "ai" && ` ${t("coach.aiWording")}`}
          </span>
        </p>
      ) : (
        <p className="flex gap-2 text-q-inaccuracy">
          <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{t("coach.unchecked")}</span>
        </p>
      )}
      {explanation.source === "ai" && checks.rejected_drafts > 0 && (
        <p>{t("coach.rejected", { count: checks.rejected_drafts })}</p>
      )}
      {reason && (aiConfigured || reason !== "ai_not_configured") && <p>{fallbackText(reason, t)}</p>}
    </div>
  );
}

/** A finished explanation: headline, sections and the verification note. No requests; used by the
 * coach card and by the public shared-game page (which shows saved explanations only). */
export function ExplanationView({
  explanation,
  aiConfigured,
}: {
  explanation: Omit<CoachExplanation, "id">;
  aiConfigured: boolean;
}) {
  const { t } = useI18n();
  const content = explanation.content;
  if (!content) return null;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="font-display text-lg leading-snug text-fog-100">
          <Notation text={content.headline} />
        </p>
        {explanation.source && (
          <Badge tone={explanation.source === "ai" ? "lens" : "neutral"}>
            {explanation.source === "ai" ? (
              <>
                <Sparkles className="h-3 w-3" aria-hidden /> {t("coach.aiBadge")}
              </>
            ) : (
              t("coach.engineBadge")
            )}
          </Badge>
        )}
      </div>
      <p className="mt-1.5 text-xs text-fog-500">
        {t("coach.difficulty")}{" "}
        <span className="text-fog-300">{t(`level.${DIFFICULTY_LEVEL[content.difficulty]}`)}</span> —{" "}
        {content.difficulty_reason}
      </p>
      <dl className="mt-3 space-y-3">
        {SECTIONS.map((key) => (
          <div key={key}>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-fog-500">
              {t(`coach.section.${key}`)}
            </dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-fog-200">
              <Notation text={content[key]} />
            </dd>
          </div>
        ))}
      </dl>
      <TrustNote explanation={explanation} aiConfigured={aiConfigured} />
    </>
  );
}

/**
 * The coach's explanation of the current move. Text comes from the AI provider when one is configured and
 * its draft passes verification; otherwise from the deterministic engine-based explainer.
 * The chosen level persists across moves; once the reader has asked for one explanation, the coach
 * explains the next moves they visit without another click.
 */
export function CoachCard({ runId, ply }: { runId: string; ply: number }) {
  const { t } = useI18n();
  const me = useMe();
  const status = useCoachStatus();
  const [chosen, setChosen] = useState<ExplanationLevel | null>(null);
  const [engaged, setEngaged] = useState(false);
  const level = chosen ?? me.data?.explanation_level ?? "intermediate";
  const aiConfigured = status.data?.configured ?? false;

  return (
    <section className="card p-4" aria-labelledby="coach-heading">
      <h2 id="coach-heading" className="eyebrow flex items-center gap-1.5">
        <GraduationCap className="h-3.5 w-3.5" aria-hidden />
        {t("coach.title")}
      </h2>
      <Segmented
        className="mt-3"
        size="sm"
        label={t("coach.level")}
        value={level}
        options={LEVELS.map((value) => ({ value, label: t(`level.${value}`) }))}
        onChange={setChosen}
      />
      <CoachBody
        key={`${ply}:${level}`}
        runId={runId}
        ply={ply}
        level={level}
        aiConfigured={aiConfigured}
        autoRequest={engaged}
        onRequested={() => setEngaged(true)}
      />
    </section>
  );
}

function CoachBody({
  runId,
  ply,
  level,
  aiConfigured,
  autoRequest,
  onRequested,
}: {
  runId: string;
  ply: number;
  level: ExplanationLevel;
  aiConfigured: boolean;
  autoRequest: boolean;
  onRequested: () => void;
}) {
  const { t, errorText } = useI18n();
  const explanation = useExplanation(runId, ply, level);
  const request = useRequestExplanation(runId, ply);
  const data = explanation.data;
  const working = data && (data.status === "queued" || data.status === "running");
  const ask = (force = false) => {
    onRequested();
    request.mutate({ level, force });
  };

  useEffect(() => {
    if (autoRequest && data === null && request.isIdle) request.mutate({ level });
  }, [autoRequest, data, request, level]);

  return (
    <div aria-live="polite" aria-busy={Boolean(working)} className="mt-3">
      {explanation.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-16" />
        </div>
      ) : explanation.isError ? (
        <InlineError>{errorText(explanation.error)}</InlineError>
      ) : !data ? (
        <div className="rounded-lg bg-white/[0.03] p-3">
          <p className="text-sm text-fog-300">{aiConfigured ? t("coach.intro.ai") : t("coach.intro.engine")}</p>
          <Button
            className="mt-3"
            size="sm"
            icon={<GraduationCap className="h-4 w-4" aria-hidden />}
            loading={request.isPending}
            onClick={() => ask()}
          >
            {t("coach.explain")}
          </Button>
        </div>
      ) : working ? (
        <p className="flex items-center gap-2 text-sm text-fog-300">
          <Spinner size={16} /> {t("coach.writing")}
        </p>
      ) : data.status === "failed" || !data.content ? (
        <div>
          <InlineError>{t("coach.failed")}</InlineError>
          <Button className="mt-2" size="sm" variant="secondary" onClick={() => ask(true)}>
            {t("common.tryAgain")}
          </Button>
        </div>
      ) : (
        <article>
          <ExplanationView explanation={data} aiConfigured={aiConfigured} />
          {aiConfigured && (
            <Button
              className="mt-2"
              size="sm"
              variant="ghost"
              icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden />}
              loading={request.isPending}
              onClick={() => ask(true)}
            >
              {t("coach.rewrite")}
            </Button>
          )}
        </article>
      )}
      {request.isError && <InlineError>{errorText(request.error)}</InlineError>}
    </div>
  );
}
