import { FileUp, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { PreviewRow } from "../components/import/PreviewRow";
import { Button } from "../components/ui/Button";
import { InlineError, Notice, Spinner } from "../components/ui/Feedback";
import { Checkbox } from "../components/ui/Field";
import { Container } from "../components/ui/Layout";
import { Segmented } from "../components/ui/Segmented";
import { useI18n } from "../i18n/context";
import type { SimpleKey } from "../i18n/translate";
import { api, ApiError } from "../lib/api";
import { cn } from "../lib/format";
import { useCommitImport, usePreviewImport } from "../lib/queries";
import type { ImportPreview } from "../lib/types";
import { useFileDrop } from "../lib/useFileDrop";
import { notify } from "../state/notifications";

const MAX_BYTES = 1_000_000;
/** PGN syntax, the same in every language: tag names and moves are standard notation (ADR-0009 §5). */
const PGN_PLACEHOLDER = '[Event "…"]\n[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 Nc6 …';

/** On this page an unknown import means the preview expired, not that something was deleted. */
const COMMIT_ERRORS = { not_found: "import.error.expired" } as const;

/** Failures that say nothing about the PGN, so sending the same one again can work. */
const RETRYABLE = new Set([
  "network_error",
  "service_unavailable",
  "internal_error",
  "csrf_unavailable",
  "rate_limited",
  "error",
]);

type Source = { text: string } | { file: File };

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

export default function ImportPage() {
  const { t, errorText } = useI18n();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [clientError, setClientError] = useState<SimpleKey | null>(null);
  /** What was last sent to be read, so it can be sent again. */
  const [source, setSource] = useState<Source | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [autoAnalyse, setAutoAnalyse] = useState(true);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const returning = useRef(false);
  const previewMutation = usePreviewImport();
  const commit = useCommitImport();
  const reading = previewMutation.isPending;
  const dragging = useFileDrop(previewFiles, !preview && !reading);

  // The form and the result replace each other, so the focus moves with them instead of falling to the page.
  useEffect(() => {
    if (preview) resultHeading.current?.focus();
    else if (returning.current) {
      returning.current = false;
      (textInput.current ?? chooseButton.current)?.focus();
    }
  }, [preview]);

  function read(next: Source) {
    setSource(next);
    previewMutation.mutate(next, {
      onSuccess: (result) => {
        commit.reset();
        setPreview(result);
        // Games the user already has start unselected: importing them again would only open the saved copy.
        setSelected(new Set(result.games.filter((g) => g.is_valid && !g.in_library).map((g) => g.index)));
      },
    });
  }

  function refuse(reason: SimpleKey) {
    previewMutation.reset();
    setClientError(reason);
  }

  function previewText() {
    setClientError(null);
    if (!text.trim()) refuse("import.error.empty");
    else if (new Blob([text]).size > MAX_BYTES) refuse("import.error.textTooLarge");
    else read({ text });
  }

  function previewFiles(files: File[]) {
    const [file] = files;
    if (!file) return;
    setMode("upload");
    setClientError(null);
    if (files.length > 1) refuse("import.error.oneFile");
    else if (!/\.(pgn|txt)$/i.test(file.name)) refuse("import.error.fileType");
    else if (file.size > MAX_BYTES) refuse("import.error.fileTooLarge");
    else read({ file });
  }

  function backToForm() {
    returning.current = true;
    setPreview(null);
    previewMutation.reset();
    commit.reset();
  }

  function toggle(index: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  function onCommit() {
    if (!preview) return;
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
              // The game is imported and this page is about to close, so a notice carries the reason; the
              // workspace has the button to start the analysis again.
              notify("error", t("import.analysisNotStarted", { reason: errorText(err) }));
            }
          }
          void navigate(`/games/${only.id}`);
        },
      },
    );
  }

  const games = preview?.games ?? [];
  const validCount = games.filter((g) => g.is_valid).length;
  const libraryCount = games.filter((g) => g.in_library).length;
  const fresh = games.filter((g) => g.is_valid && !g.in_library);
  const freshSelected = fresh.filter((g) => selected.has(g.index)).length;

  const error = clientError ? t(clientError) : previewMutation.error ? errorText(previewMutation.error) : null;
  const canRetry =
    !clientError && previewMutation.error instanceof ApiError && RETRYABLE.has(previewMutation.error.code);
  const expired = commit.error instanceof ApiError && commit.error.code === "not_found";
  const problem = error && (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <InlineError id="import-error">{error}</InlineError>
      {canRetry && source && (
        <Button size="sm" icon={<RotateCcw size={14} aria-hidden />} onClick={() => read(source)}>
          {t("common.tryAgain")}
        </Button>
      )}
    </div>
  );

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
              onChange={(next) => {
                setMode(next);
                setClientError(null);
                if (!reading) previewMutation.reset();
              }}
              options={[
                { value: "paste", label: t("import.paste") },
                { value: "upload", label: t("import.upload") },
              ]}
            />
            {mode === "paste" && (
              // Hidden, not removed, while a file is dragged over the page: the text keeps its undo history.
              <div className={cn("mt-4", dragging && "hidden")}>
                <label htmlFor="pgn-text" className="sr-only">
                  {t("import.pgnText")}
                </label>
                <textarea
                  id="pgn-text"
                  ref={textInput}
                  className="input min-h-[260px] resize-y font-mono text-label leading-relaxed"
                  placeholder={PGN_PLACEHOLDER}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  spellCheck={false}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "import-error import-limits" : "import-limits"}
                />
                <p id="import-limits" className="mt-1.5 text-caption text-muted">
                  {t("import.textNote")}
                </p>
                {problem}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button variant="primary" onClick={previewText} loading={reading}>
                    {t("import.preview")}
                  </Button>
                  {text === "" && (
                    <Button
                      variant="quiet"
                      onClick={() => {
                        setText(SAMPLE_PGN);
                        setClientError(null);
                        textInput.current?.focus(); // this button goes away
                      }}
                    >
                      {t("import.sample")}
                    </Button>
                  )}
                </div>
              </div>
            )}
            {(mode === "upload" || dragging) && (
              <>
                <div
                  className={cn(
                    "mt-4 flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center transition-colors",
                    dragging ? "border-accent-ink bg-raised" : "border-control bg-surface",
                  )}
                >
                  <FileUp size={32} className="text-accent-ink" aria-hidden />
                  <p className="text-primary">{t("import.drop")}</p>
                  <p className="text-body-ui text-muted">{t("import.or")}</p>
                  <Button
                    ref={chooseButton}
                    onClick={() => fileInput.current?.click()}
                    loading={reading}
                    aria-describedby={error ? "import-error import-file-note" : "import-file-note"}
                  >
                    {t("import.choose")}
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".pgn,.txt,application/x-chess-pgn,text/plain"
                    className="sr-only"
                    tabIndex={-1}
                    aria-label={t("import.file")}
                    onChange={(e) => {
                      previewFiles([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                  <p id="import-file-note" className="text-caption text-muted">
                    {t("import.fileNote")}
                  </p>
                </div>
                {mode === "upload" && problem}
              </>
            )}
            <p role="status" className="mt-3 flex items-center gap-2 text-body-ui text-secondary empty:hidden">
              {reading && source && (
                <>
                  <Spinner size={16} />
                  <span className="min-w-0 wrap-anywhere">
                    {"file" in source ? t("import.readingFile", { file: source.file.name }) : t("import.reading")}
                  </span>
                </>
              )}
            </p>
          </div>
        )}

        {preview && (
          <div className="mt-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <div className="min-w-0">
                <h2 ref={resultHeading} tabIndex={-1} className="text-title wrap-anywhere focus:outline-none">
                  {preview.filename
                    ? t("import.foundIn", { count: games.length, file: preview.filename })
                    : t("import.found", { count: games.length })}
                </h2>
                <p className="mt-0.5 text-body-ui text-secondary">
                  {t("import.importable", { count: validCount })}
                  {libraryCount > 0 && <> · {t("import.inLibraryCount", { count: libraryCount })}</>}
                </p>
              </div>
              <Button size="sm" onClick={backToForm}>
                {mode === "paste" ? t("import.editText") : t("import.chooseAnother")}
              </Button>
            </div>
            {preview.truncated && (
              <Notice tone="warning" className="mb-4">
                {t("import.truncated", { count: preview.max_games })}
              </Notice>
            )}
            {validCount === 0 && (
              <Notice tone="critical" title={t("import.noneTitle")} className="mb-4">
                {t("import.noneBody")}
              </Notice>
            )}
            <div className="panel">
              {fresh.length > 1 && (
                <Checkbox
                  className="border-b border-hairline px-4 py-3"
                  label={t("import.selectAll")}
                  checked={freshSelected === fresh.length}
                  indeterminate={freshSelected > 0 && freshSelected < fresh.length}
                  onChange={() => {
                    const all = freshSelected === fresh.length;
                    setSelected((prev) => {
                      const next = new Set(prev);
                      for (const game of fresh) {
                        if (all) next.delete(game.index);
                        else next.add(game.index);
                      }
                      return next;
                    });
                  }}
                />
              )}
              <ul className="divide-y divide-hairline" aria-label={t("import.list")}>
                {games.map((g) => (
                  <PreviewRow key={g.index} game={g} checked={selected.has(g.index)} onToggle={() => toggle(g.index)} />
                ))}
              </ul>
            </div>
            {validCount > 0 && (
              // Above whatever the shell keeps at the bottom edge: the tab bar on a phone.
              <div className="sticky bottom-[calc(var(--shell-bottom,0px)+1rem)] mt-4">
                <div className="panel flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3">
                  {selected.size === 1 ? (
                    <Checkbox
                      label={t("import.autoAnalyse")}
                      checked={autoAnalyse}
                      onChange={(e) => setAutoAnalyse(e.target.checked)}
                    />
                  ) : (
                    <p className="text-body-ui text-secondary">
                      {t("import.selected", { count: selected.size, total: validCount })}
                    </p>
                  )}
                  <Button
                    variant="primary"
                    className="ml-auto"
                    disabled={selected.size === 0}
                    loading={commit.isPending}
                    onClick={onCommit}
                  >
                    {selected.size > 0 ? t("import.commit", { count: selected.size }) : t("import.commitNone")}
                  </Button>
                  {commit.error && (
                    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1">
                      <InlineError>{errorText(commit.error, COMMIT_ERRORS)}</InlineError>
                      {expired && source && (
                        <Button size="sm" loading={reading} onClick={() => read(source)}>
                          {t("import.readAgain")}
                        </Button>
                      )}
                      {previewMutation.error && <InlineError>{errorText(previewMutation.error)}</InlineError>}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Container>
  );
}
