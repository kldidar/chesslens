import { ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Pause, Play } from "lucide-react";
import type { ReactNode } from "react";
import { useWorkspace } from "../../state/workspace";

function Control({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut: string;
  onClick: () => void;
  disabled?: boolean;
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
      className="grid h-10 flex-1 place-items-center rounded-lg text-fog-300 transition-colors hover:bg-white/[0.07] hover:text-fog-100 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

export function BoardControls() {
  const { ply, maxPly, autoplay, exploration, first, prev, next, last, flip, setAutoplay } = useWorkspace();
  const atStart = ply === 0 && !exploration;
  const atEnd = ply >= maxPly || Boolean(exploration);
  return (
    <div className="card flex items-center gap-1 p-1" role="toolbar" aria-label="Move navigation">
      <Control label="First move" shortcut="Home" onClick={first} disabled={atStart}>
        <ChevronsLeft size={20} aria-hidden />
      </Control>
      <Control
        label={exploration ? "Undo exploration move" : "Previous move"}
        shortcut="ArrowLeft"
        onClick={prev}
        disabled={atStart}
      >
        <ChevronLeft size={20} aria-hidden />
      </Control>
      <Control
        label={autoplay ? "Pause" : "Play through the game"}
        shortcut="Space"
        onClick={() => setAutoplay(!autoplay)}
        disabled={maxPly === 0}
      >
        {autoplay ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
      </Control>
      <Control label="Next move" shortcut="ArrowRight" onClick={next} disabled={atEnd}>
        <ChevronRight size={20} aria-hidden />
      </Control>
      <Control label="Last move" shortcut="End" onClick={last} disabled={ply >= maxPly && !exploration}>
        <ChevronsRight size={20} aria-hidden />
      </Control>
      <div className="mx-1 h-6 w-px bg-white/10" aria-hidden />
      <Control label="Flip board" shortcut="F" onClick={flip}>
        <ArrowUpDown size={18} aria-hidden />
      </Control>
    </div>
  );
}
