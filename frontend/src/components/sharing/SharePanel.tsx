import { Link2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { errorMessage } from "../../lib/api";
import { formatDuration } from "../../lib/format";
import { useCreateShare, useRevokeShare, useRunVideos, useShares } from "../../lib/queries";
import type { ShareExpiryDays } from "../../lib/types";
import { Button } from "../ui/Button";
import { InlineError, Skeleton } from "../ui/Feedback";
import { ShareLinkRow } from "./ShareLinkRow";

const EXPIRY: { value: string; label: string }[] = [
  { value: "", label: "Never (until turned off)" },
  { value: "1", label: "After 1 day" },
  { value: "7", label: "After 7 days" },
  { value: "30", label: "After 30 days" },
];

const FIELD =
  "h-9 w-full rounded-lg border border-white/10 bg-ink-900/60 px-2.5 text-sm text-fog-100 disabled:opacity-50";

/** Create and manage public links for one analysed game. Games stay private until a link is made. */
export function SharePanel({ gameId, runId, onClose }: { gameId: string; runId: string; onClose: () => void }) {
  const shares = useShares(gameId);
  const videos = useRunVideos(runId);
  const create = useCreateShare();
  const revoke = useRevokeShare();
  const [hideNames, setHideNames] = useState(false);
  const [expiry, setExpiry] = useState("");
  const [videoId, setVideoId] = useState("");

  const finished = (videos.data ?? []).filter((v) => v.status === "completed" && !v.expired);
  const videoChoice = hideNames ? "" : videoId;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    create.mutate({
      game_id: gameId,
      run_id: runId,
      hide_names: hideNames,
      expires_in_days: expiry ? (Number(expiry) as ShareExpiryDays) : null,
      video_id: videoChoice || null,
    });
  }

  return (
    <section id="share-panel" className="card mb-5 p-4 sm:p-5" aria-labelledby="share-heading">
      <div className="flex items-start justify-between gap-3">
        <h2 id="share-heading" className="flex items-center gap-2 font-semibold">
          <Link2 className="h-4 w-4 text-lens-400" aria-hidden /> Share this analysis
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sharing"
          className="-m-1 rounded-lg p-1 text-fog-400 hover:bg-white/[0.06] hover:text-fog-100"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p className="mt-1.5 max-w-3xl text-sm text-fog-400">
        Your games are private. A link lets anyone who has it see this game, its Stockfish analysis and the coach
        explanations already saved for it, read-only. Nothing else in your account is visible, and you can turn the link
        off at any time.
      </p>

      <form
        onSubmit={onSubmit}
        className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[auto_1fr_1fr_auto]"
      >
        <label className="flex items-start gap-2 text-sm text-fog-200 lg:pb-2">
          <input
            type="checkbox"
            checked={hideNames}
            onChange={(e) => setHideNames(e.target.checked)}
            className="mt-0.5 accent-lens-400"
          />
          <span>
            Hide player names
            <span className="block text-xs text-fog-500">Also hides event, site and round.</span>
          </span>
        </label>
        <label className="text-xs text-fog-400">
          Link expires
          <select value={expiry} onChange={(e) => setExpiry(e.target.value)} className={`${FIELD} mt-1`}>
            {EXPIRY.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-fog-400">
          Video
          <select
            value={videoChoice}
            onChange={(e) => setVideoId(e.target.value)}
            disabled={hideNames || finished.length === 0}
            aria-describedby="share-video-hint"
            className={`${FIELD} mt-1`}
          >
            <option value="">No video</option>
            {finished.map((v) => (
              <option key={v.id} value={v.id}>
                {v.config.aspect} · {formatDuration(v.duration_seconds)}
                {v.config.title ? ` · ${v.config.title}` : ""}
              </option>
            ))}
          </select>
          <span id="share-video-hint" className="sr-only">
            {hideNames ? "Videos show the players' names, so they cannot be attached when names are hidden." : ""}
          </span>
        </label>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Create link
        </Button>
      </form>
      {hideNames && finished.length > 0 && (
        <p className="mt-2 text-xs text-fog-500">
          Videos show the players' names, so they can't be attached while names are hidden.
        </p>
      )}
      {create.isError && <InlineError>{errorMessage(create.error)}</InlineError>}
      {revoke.isError && <InlineError>{errorMessage(revoke.error)}</InlineError>}

      <div className="mt-4" aria-live="polite">
        {shares.isPending ? (
          <Skeleton className="h-16" />
        ) : shares.isError ? (
          <InlineError>{errorMessage(shares.error)}</InlineError>
        ) : shares.data.length === 0 ? (
          <p className="text-sm text-fog-500">No public links for this game. It is private.</p>
        ) : (
          <>
            <h3 className="eyebrow mb-2">Active links ({shares.data.length})</h3>
            <ul className="space-y-2">
              {shares.data.map((link) => (
                <ShareLinkRow
                  key={link.id}
                  link={link}
                  revoking={revoke.isPending && revoke.variables === link.id}
                  onRevoke={() => revoke.mutate(link.id)}
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
