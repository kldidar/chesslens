import { Download, Film, Trash2, X } from "lucide-react";
import { Link } from "react-router";
import { useI18n } from "../../i18n/context";
import { formatDuration } from "../../lib/format";
import { useCancelVideo, useDeleteVideo } from "../../lib/queries";
import type { VideoRender } from "../../lib/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { InlineError, ProgressBar } from "../ui/Feedback";

const ASPECT_LABEL = { landscape: "16:9", portrait: "9:16", square: "1:1" } as const;
function StatusBadge({ video }: { video: VideoRender }) {
  const { t } = useI18n();
  if (video.status === "completed")
    return video.expired ? <Badge>{t("render.expired")}</Badge> : <Badge tone="good">{t("render.ready")}</Badge>;
  if (video.status === "failed") return <Badge tone="bad">{t("render.failed")}</Badge>;
  if (video.status === "cancelled") return <Badge>{t("render.cancelled")}</Badge>;
  return <Badge tone="lens">{video.status === "queued" ? t("render.queued") : t("render.rendering")}</Badge>;
}

/** One render job: live progress while rendering, an inline player and a download link once done. */
export function RenderCard({ video, showGameLink = false }: { video: VideoRender; showGameLink?: boolean }) {
  const { t, fmt, errorText, jobErrorText } = useI18n();
  const cancel = useCancelVideo();
  const remove = useDeleteVideo();
  const active = video.status === "queued" || video.status === "running";
  const title = video.config.title || t("render.untitled");
  const { frames_done, frames_total } = video.progress;
  const moments = video.plan.moments?.length;

  return (
    <article className="card overflow-hidden" aria-label={t("render.label", { title })} data-testid="render-card">
      {video.status === "completed" && video.file_url && (
        <div className="flex justify-center bg-ink-950">
          <video
            controls
            preload="metadata"
            src={video.file_url}
            className="max-h-[420px] max-w-full"
            style={{ aspectRatio: `${video.width} / ${video.height}` }}
            aria-label={t("render.preview", { title })}
          >
            {t("render.noPlayback")}
          </video>
        </div>
      )}
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <Film size={18} className="mt-0.5 shrink-0 text-fog-400" aria-hidden />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-medium text-fog-100">{title}</h3>
            <p className="text-xs text-fog-500">
              {[
                ASPECT_LABEL[video.config.aspect],
                `${video.width}×${video.height}`,
                formatDuration(video.duration_seconds),
                moments != null ? t("render.moments", { count: moments }) : null,
                fmt.relative(video.created_at),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <StatusBadge video={video} />
        </div>

        {active && (
          <div aria-live="polite" className="flex flex-col gap-1.5">
            <ProgressBar
              value={frames_total ? frames_done / frames_total : 0}
              label={t("render.progress", { title })}
            />
            <p className="flex justify-between text-xs text-fog-400">
              <span>{t(`render.stage.${video.stage}`)}</span>
              <span className="font-mono tabular-nums">
                {t("render.frames", { done: frames_done, total: frames_total })}
              </span>
            </p>
          </div>
        )}

        {video.status === "failed" && video.error && (
          <InlineError>{jobErrorText(video.error.code) ?? t("error.generic")}</InlineError>
        )}
        {video.status === "completed" && video.expired && (
          <p className="text-sm text-fog-400">{t("render.expiredNote")}</p>
        )}
        {(cancel.error ?? remove.error) && <InlineError>{errorText(cancel.error ?? remove.error)}</InlineError>}

        <div className="flex flex-wrap items-center gap-2">
          {video.download_url && (
            <a
              href={video.download_url}
              download
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-lens-400 px-3.5 text-sm font-medium text-ink-950 transition-colors hover:bg-lens-300"
            >
              <Download size={16} aria-hidden /> {t("render.download")}
              <span className="font-normal text-ink-950/70">{fmt.bytes(video.file_size)}</span>
            </a>
          )}
          {showGameLink && (
            <Link to={`/games/${video.game_id}/video`} className="px-2 text-sm text-fog-400 hover:text-fog-100">
              {t("render.openStudio")}
            </Link>
          )}
          <div className="ml-auto flex gap-1">
            {active ? (
              <Button
                size="sm"
                variant="ghost"
                loading={cancel.isPending}
                onClick={() => cancel.mutate(video.id)}
                icon={<X size={14} aria-hidden />}
              >
                {t("common.cancel")}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                loading={remove.isPending}
                onClick={() => remove.mutate(video.id)}
                icon={<Trash2 size={14} aria-hidden />}
                aria-label={t("render.delete", { title })}
              >
                {t("common.delete")}
              </Button>
            )}
          </div>
        </div>
        {video.status === "completed" && video.expires_at && !video.expired && (
          <p className="text-xs text-fog-500">{t("render.keptUntil", { date: fmt.date(video.expires_at) })}</p>
        )}
      </div>
    </article>
  );
}
