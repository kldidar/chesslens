import { Clapperboard } from "lucide-react";
import { Link } from "react-router";
import { RenderCard } from "../components/video/RenderCard";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/Feedback";
import { Container } from "../components/ui/Layout";
import { useI18n } from "../i18n/context";
import { useVideoLibrary } from "../lib/queries";

/** Every video the user has rendered, newest first. */
export default function VideosPage() {
  const { t } = useI18n();
  const videos = useVideoLibrary();
  return (
    <Container className="py-5">
      <h1 className="text-title sm:text-page-title">{t("videos.title")}</h1>
      <p className="mt-1 text-body-ui text-muted">{t("videos.lead")}</p>
      <div className="mt-6">
        {videos.isPending ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        ) : videos.isError ? (
          <ErrorState error={videos.error} onRetry={() => void videos.refetch()} />
        ) : videos.data.length === 0 ? (
          <EmptyState
            icon={<Clapperboard size={28} aria-hidden />}
            title={t("videos.empty")}
            action={
              <Link to="/dashboard" className="text-accent-ink hover:underline">
                {t("videos.pick")}
              </Link>
            }
          >
            {t("videos.emptyBody")}
          </EmptyState>
        ) : (
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {videos.data.map((v) => (
              <RenderCard key={v.id} video={v} showGameLink />
            ))}
          </div>
        )}
      </div>
    </Container>
  );
}
