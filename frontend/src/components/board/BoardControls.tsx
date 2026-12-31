import { ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Pause, Play } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import { useWorkspace } from "../../state/workspace";

function Control({
  label,
  shortcut,
  onClick,
  disabled,
  phone = true,
  children,
}: {
  label: string;
  shortcut: string;
  onClick: () => void;
  disabled?: boolean;
  /** False for a control that the studio bar's "More" menu offers below 640 px. */
  phone?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-keyshortcuts={shortcut}
      title={`${label} (${shortcut})`}
      className={cn(
        // 44 px tall on a touch screen (INTERACTION_SPEC §11).
        "h-10 flex-1 place-items-center rounded-md text-secondary transition-colors pointer-coarse:h-11",
        "hover:bg-raised hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent",
        phone ? "grid" : "hidden sm:grid",
      )}
    >
      {children}
    </button>
  );
}

/**
 * The replay controls. `flipOnPhone={false}` leaves "Flip board" out below 640 px, where the studio bar's "More"
 * menu offers it (SCREEN_MAP §2), so the five replay buttons get the width.
 */
export function BoardControls({ flipOnPhone = true }: { flipOnPhone?: boolean }) {
  const { t } = useI18n();
  const { ply, maxPly, autoplay, exploration, first, prev, next, last, flip, setAutoplay } = useWorkspace();
  const atStart = ply === 0 && !exploration;
  const atEnd = ply >= maxPly || Boolean(exploration);
  return (
    <div className="panel flex items-center gap-1 p-1" role="toolbar" aria-label={t("controls.label")}>
      <Control label={t("controls.first")} shortcut="Home" onClick={first} disabled={atStart}>
        <ChevronsLeft size={20} aria-hidden />
      </Control>
      <Control
        label={exploration ? t("controls.undoExplore") : t("controls.prev")}
        shortcut="ArrowLeft"
        onClick={prev}
        disabled={atStart}
      >
        <ChevronLeft size={20} aria-hidden />
      </Control>
      <Control
        label={autoplay ? t("controls.pause") : t("controls.play")}
        shortcut="Space"
        onClick={() => setAutoplay(!autoplay)}
        disabled={maxPly === 0}
      >
        {autoplay ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
      </Control>
      <Control label={t("controls.next")} shortcut="ArrowRight" onClick={next} disabled={atEnd}>
        <ChevronRight size={20} aria-hidden />
      </Control>
      <Control label={t("controls.last")} shortcut="End" onClick={last} disabled={ply >= maxPly && !exploration}>
        <ChevronsRight size={20} aria-hidden />
      </Control>
      <div className={cn("mx-1 h-6 w-px bg-raised", flipOnPhone ? "block" : "hidden sm:block")} aria-hidden />
      <Control label={t("controls.flip")} shortcut="F" onClick={flip} phone={flipOnPhone}>
        <ArrowUpDown size={18} aria-hidden />
      </Control>
    </div>
  );
}
