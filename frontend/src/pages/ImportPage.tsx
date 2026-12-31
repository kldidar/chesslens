import { AlertTriangle, CheckCircle2, FileUp, Info, Library, XCircle } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { InlineError } from "../components/ui/Feedback";
import { Segmented } from "../components/ui/Segmented";
import { Container } from "../components/ui/Layout";
import { useI18n } from "../i18n/context";
import { enumLabel } from "../i18n/labels";
import type { SimpleKey } from "../i18n/translate";
import { api } from "../lib/api";
import { cn } from "../lib/format";
import { useCommitImport, usePreviewImport } from "../lib/queries";
import { notify } from "../state/notifications";
import type { ImportPreview, PreviewGame } from "../lib/types";

const MAX_BYTES = 1_000_000;
/** PGN syntax, the same in every language: tag names and moves are standard notation (ADR-0009 §5). */
const PGN_PLACEHOLDER = '[Event "…"]\n[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 Nc6 …';

/** On this page an unknown import means the preview expired, not that something was deleted. */
const COMMIT_ERRORS = { not_found: "import.error.expired" } as const;

// "The Opera Game", Morphy vs. Duke Karl / Count Isouard, Paris 1858 (historical game record).
const SAMPLE_PGN = `[Event "Paris"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[Round "?"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]
[ECO "C41"]
[Opening "Philidor Defense"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0
`;

function GameCard({ game, checked, onToggle }: { game: PreviewGame; checked: boolean; onToggle: () => void }) {
  const errors = game.issues.filter((i) => i.severity === "error");
  const warnings = game.issues.filter((i) => i.severity === "warning");
  const { t, fmt } = useI18n();
  const date = fmt.pgnDate(game.date);
  const id = `game-${game.index}`;
  return (
    <li className={cn("panel p-4 transition-colors", checked && "border-accent-ink", !game.is_valid && "opacity-80")}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          className="mt-1 h-4 w-4"
          checked={checked}
          disabled={!game.is_valid}
          onChange={onToggle}
          aria-describedby={`${id}-meta`}
        />
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block cursor-pointer font-medium">
            {game.white}
            {game.white_elo ? <span className="text-muted"> {game.white_elo}</span> : null}
            <span className="text-muted"> {t("common.versus")} </span>
            {game.black}
            {game.black_elo ? <span className="text-muted"> {game.black_elo}</span> : null}
            <span className="ml-2 font-mono text-body-ui text-secondary">{game.result}</span>
          </label>
          <p id={`${id}-meta`} className="mt-0.5 text-body-ui text-muted">
            {[
              game.event && game.event !== "?" ? game.event : null,
              date,
              game.opening || game.eco || null,
              t("import.plies", { count: game.ply_count }),
              enumLabel("final", game.final_status, t),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {game.preview_san.length > 0 && (
            <p className="mt-2 truncate font-mono text-caption text-muted">
              {game.preview_san.join(" ")}
              {game.ply_count > game.preview_san.length ? " …" : ""}
            </p>
          )}
          {game.in_library && (
            <p className="mt-2 text-body-ui text-secondary">
              {t("import.inLibraryNote")}{" "}
              <Link to={`/games/${game.in_library}`} className="font-medium text-accent-ink hover:underline">
                {t("import.openSaved")}
              </Link>
            </p>
          )}
          {(errors.length > 0 || warnings.length > 0) && (
            <ul className="mt-2 space-y-1 text-body-ui">
              {errors.map((issue, i) => (
                <li key={`e${i}`} className="flex gap-1.5 text-q-ink-blunder">
                  <XCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
                  <span>{issue.message}</span>
                </li>
              ))}
              {warnings.map((issue, i) => (
                <li key={`w${i}`} className="flex gap-1.5 text-q-ink-inaccuracy">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {game.in_library ? (
          <Badge tone="accent">
            <Library size={12} aria-hidden /> {t("import.inLibrary")}
          </Badge>
        ) : game.is_valid ? (
          <Badge>
            <CheckCircle2 size={12} aria-hidden /> {t("import.valid")}
          </Badge>
        ) : (
          <Badge tone="critical">{t("import.invalid")}</Badge>
        )}
      </div>
    </li>
  );
}

export default function ImportPage() {
  const { t, errorText } = useI18n();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [clientError, setClientError] = useState<SimpleKey | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [autoAnalyse, setAutoAnalyse] = useState(true);
  const [analyseError, setAnalyseError] = useState<unknown>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewMutation = usePreviewImport();
  const commit = useCommitImport();

  function receive(result: ImportPreview) {
    setPreview(result);
    // Games the user already has start unselected: importing them again would only open the saved copy.
    setSelected(new Set(result.games.filter((g) => g.is_valid && !g.in_library).map((g) => g.index)));
  }

  function previewText() {
    setClientError(null);
    if (!text.trim()) {
      setClientError("import.error.empty");
      return;
    }
    if (new Blob([text]).size > MAX_BYTES) {
      setClientError("import.error.textTooLarge");
      return;
    }
    previewMutation.mutate({ text }, { onSuccess: receive });
  }

  function previewFile(file: File | undefined) {
    setClientError(null);
    if (!file) return;
    if (!/\.(pgn|txt)$/i.test(file.name)) {
      setClientError("import.error.fileType");
      return;
    }
    if (file.size > MAX_BYTES) {
      setClientError("import.error.fileTooLarge");
      return;
    }
    previewMutation.mutate({ file }, { onSuccess: receive });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    previewFile(event.dataTransfer.files[0]);
  }

  function toggle(index: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function onCommit() {
    if (!preview) return;
    setAnalyseError(null);
    commit.mutate(
      { importId: preview.import_id, indices: [...selected].sort((a, b) => a - b) },
      {
        onSuccess: async ({ games, results }) => {
          // An identical pair in one file is one game, so count games, not indices.
          const added = new Set(results.filter((r) => r.created).map((r) => r.game_id)).size;
          const existing = games.length - added;
          const only = games.length === 1 ? games[0] : undefined;
          if (!only) {
            if (added > 0) notify("success", t("import.added", { count: added }));
            if (existing > 0) notify("info", t("import.existing", { count: existing }));
            void navigate("/dashboard");
            return;
          }
          if (existing > 0) notify("info", t("import.existing", { count: existing }));
          if (autoAnalyse) {
            try {
              await api.post(`/api/games/${only.id}/analyses/`, { preset: "standard" });
            } catch (err) {
              // The game is imported; the workspace lets the user retry the analysis.
              setAnalyseError(err);
            }
          }
          void navigate(`/games/${only.id}`);
        },
      },
    );
  }

  const validCount = preview?.games.filter((g) => g.is_valid).length ?? 0;
  const libraryCount = preview?.games.filter((g) => g.in_library).length ?? 0;
  const error = clientError ? t(clientError) : previewMutation.error ? errorText(previewMutation.error) : null;

  return (
    <Container className="py-8">
      <div className="max-w-3xl">
        <h1 className="text-page-title">{t("import.title")}</h1>
        <p className="mt-2 text-secondary">{t("import.lead")}</p>

        {!preview && (
          <div className="mt-6">
            <Segmented
              label={t("import.method")}
              value={mode}
              onChange={setMode}
              options={[
                { value: "paste", label: t("import.paste") },
                { value: "upload", label: t("import.upload") },
              ]}
            />
            {mode === "paste" ? (
              <div className="mt-4">
                <label htmlFor="pgn-text" className="sr-only">
                  {t("import.pgnText")}
                </label>
                <textarea
                  id="pgn-text"
                  className="input min-h-[260px] resize-y font-mono text-label leading-relaxed"
                  placeholder={PGN_PLACEHOLDER}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  spellCheck={false}
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button variant="primary" onClick={previewText} loading={previewMutation.isPending}>
                    {t("import.preview")}
                  </Button>
                  <Button variant="quiet" onClick={() => setText(SAMPLE_PGN)}>
                    {t("import.sample")}
                  </Button>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={cn(
                  "mt-4 flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center transition-colors",
                  dragging ? "border-accent-ink bg-raised" : "border-control bg-surface",
                )}
              >
                <FileUp size={32} className="text-accent-ink" aria-hidden />
                <p className="text-primary">{t("import.drop")}</p>
                <p className="text-body-ui text-muted">{t("import.or")}</p>
                <Button
                  variant="secondary"
                  onClick={() => fileInput.current?.click()}
                  loading={previewMutation.isPending}
                >
                  {t("import.choose")}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".pgn,.txt,application/x-chess-pgn,text/plain"
                  className="sr-only"
                  aria-label={t("import.file")}
                  onChange={(e) => {
                    previewFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <p className="text-caption text-muted">{t("import.fileNote")}</p>
              </div>
            )}
            <InlineError>{error}</InlineError>
          </div>
        )}

        {preview && (
          <div className="mt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-body-ui text-secondary">
                {preview.filename
                  ? t("import.foundIn", { count: preview.games.length, file: preview.filename })
                  : t("import.found", { count: preview.games.length })}{" "}
                · {t("import.importable", { count: validCount })}
                {libraryCount > 0 && <> · {t("import.inLibraryCount", { count: libraryCount })}</>}
              </p>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => {
                  setPreview(null);
                  previewMutation.reset();
                  commit.reset();
                }}
              >
                {t("import.startOver")}
              </Button>
            </div>
            {preview.truncated && (
              <p className="mb-4 flex gap-2 rounded-md border border-warning bg-warning/10 p-3 text-body-ui text-q-ink-inaccuracy">
                <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
                {t("import.truncated", { count: preview.max_games })}
              </p>
            )}
            <ul className="space-y-3" aria-label={t("import.list")}>
              {preview.games.map((g) => (
                <GameCard key={g.index} game={g} checked={selected.has(g.index)} onToggle={() => toggle(g.index)} />
              ))}
            </ul>
            <div className="sticky bottom-4 mt-6">
              <div className="panel flex flex-wrap items-center gap-4 p-4">
                <label className="flex items-center gap-2 text-body-ui text-secondary">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={autoAnalyse}
                    onChange={(e) => setAutoAnalyse(e.target.checked)}
                    disabled={selected.size !== 1}
                  />
                  {t("import.autoAnalyse")}{" "}
                  {selected.size > 1 && <span className="text-muted">{t("import.singleOnly")}</span>}
                </label>
                <Button
                  variant="primary"
                  className="ml-auto"
                  disabled={selected.size === 0}
                  loading={commit.isPending}
                  onClick={onCommit}
                >
                  {selected.size > 0 ? t("import.commit", { count: selected.size }) : t("import.commitNone")}
                </Button>
                <InlineError>
                  {commit.error
                    ? errorText(commit.error, COMMIT_ERRORS)
                    : analyseError
                      ? errorText(analyseError)
                      : null}
                </InlineError>
              </div>
            </div>
          </div>
        )}
      </div>
    </Container>
  );
}
