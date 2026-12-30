import { Check, Copy, ExternalLink, Link2Off } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cn, formatRelative } from "../../lib/format";
import type { ShareLink } from "../../lib/types";
import { Button } from "../ui/Button";

function shareUrl(link: Pick<ShareLink, "path">): string {
  return `${window.location.origin}${link.path}`;
}

function describe(link: ShareLink): string {
  const parts = [link.hide_names ? "Names hidden" : "Names shown"];
  if (link.video_id) parts.push(link.video_available ? "with video" : "video expired");
  if (link.expired) parts.push("expired");
  else if (link.expires_at) parts.push(`expires ${new Date(link.expires_at).toLocaleDateString()}`);
  else parts.push("no expiry");
  parts.push(`${link.view_count} view${link.view_count === 1 ? "" : "s"}`);
  return parts.join(" · ");
}

/** One public link: the URL with copy/open, what it exposes, and a button that turns it off. */
export function ShareLinkRow({
  link,
  onRevoke,
  revoking,
  showGame = false,
}: {
  link: ShareLink;
  onRevoke: () => void;
  revoking: boolean;
  showGame?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const url = shareUrl(link);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <li
      data-testid="share-link"
      className={cn("rounded-xl border border-white/[0.07] p-3", link.expired && "opacity-60")}
    >
      {showGame && (
        <Link
          to={`/games/${link.game_id}`}
          className="mb-1.5 block truncate text-sm font-medium text-fog-100 hover:text-lens-300"
        >
          {link.game_title}
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          readOnly
          value={url}
          aria-label="Public link"
          onFocus={(e) => e.currentTarget.select()}
          className="h-8 min-w-0 flex-1 basis-56 rounded-lg border border-white/10 bg-ink-900/60 px-2.5 font-mono text-xs text-fog-200"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void copy()}
          icon={copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
        <a
          href={link.path}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open the public page in a new tab"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-fog-300 hover:bg-white/[0.06] hover:text-fog-100"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
        <Button
          size="sm"
          variant="danger"
          loading={revoking}
          onClick={onRevoke}
          icon={<Link2Off className="h-3.5 w-3.5" aria-hidden />}
        >
          Turn off
        </Button>
      </div>
      <p className="mt-1.5 text-xs text-fog-500">
        {describe(link)} · created {formatRelative(link.created_at)}
      </p>
    </li>
  );
}
