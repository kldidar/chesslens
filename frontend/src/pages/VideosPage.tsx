import { Clapperboard } from "lucide-react";
import { Link } from "react-router";
import { RenderCard } from "../components/video/RenderCard";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/Feedback";
import { useVideoLibrary } from "../lib/queries";

/** Every video the user has rendered, newest first. */
export default function VideosPage() {
  const videos = useVideoLibrary();
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6">
      <h1 className="font-display text-2xl sm:text-3xl">Videos</h1>
      <p className="mt-1 text-sm text-fog-400">MP4 recaps rendered from your analysed games. Private to you.</p>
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
            title="No videos yet"
            action={
              <Link to="/dashboard" className="text-lens-300 hover:text-lens-200">
                Pick a game
              </Link>
            }
          >
            Open an analysed game and choose “Create video” to render an MP4 of its key moments.
          </EmptyState>
        ) : (
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {videos.data.map((v) => (
              <RenderCard key={v.id} video={v} showGameLink />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
