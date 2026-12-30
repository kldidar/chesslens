import { Check, Copy, ExternalLink, Link2Off } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useI18n, type I18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import type { ShareLink } from "../../lib/types";
import { Button } from "../ui/Button";

function shareUrl(link: Pick<ShareLink, "path">): string {
  return `${window.location.origin}${link.path}`;
}

function describe(link: ShareLink, { t, fmt }: Pick<I18n, "t" | "fmt">): string {
  const parts = [link.hide_names ? t("share.namesHidden") : t("share.namesShown")];
  if (link.video_id) parts.push(link.video_available ? t("share.withVideo") : t("share.videoExpired"));
  if (link.expired) parts.push(t("share.expired"));
  else if (link.expires_at) parts.push(t("share.expiresOn", { date: fmt.date(link.expires_at) }));
  else parts.push(t("share.noExpiry"));
  parts.push(t("share.views", { count: link.view_count }));
  parts.push(t("share.created", { when: fmt.relative(link.created_at) }));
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
  const i18n = useI18n();
  const { t } = i18n;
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
    <li data-testid="share-link" className={cn("rounded-md border border-hairline p-3", link.expired && "opacity-60")}>
      {showGame && (
        <Link
          to={`/games/${link.game_id}`}
          className="mb-1.5 block truncate text-body-ui font-medium text-primary hover:text-accent-ink"
        >
          {link.game_title}
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          readOnly
          value={url}
          aria-label={t("share.link")}
          onFocus={(e) => e.currentTarget.select()}
          className="h-8 min-w-0 flex-1 basis-56 rounded-md border border-hairline bg-canvas px-2.5 font-mono text-caption text-primary"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void copy()}
          icon={copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
        >
          {copied ? t("common.copied") : t("common.copy")}
        </Button>
        <a
          href={link.path}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("share.open")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-secondary hover:bg-raised hover:text-primary"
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
          {t("share.turnOff")}
        </Button>
      </div>
      <p className="mt-1.5 text-caption text-muted">{describe(link, i18n)}</p>
    </li>
  );
}
