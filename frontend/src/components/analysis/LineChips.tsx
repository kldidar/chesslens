import { numberedLine } from "../../lib/chess";
import { cn } from "../../lib/format";

/** A principal variation rendered with move numbers from the position it starts in. */
export function LineChips({
  fen,
  sans,
  max = 12,
  className,
}: {
  fen: string;
  sans: string[];
  max?: number;
  className?: string;
}) {
  const items = numberedLine(fen, sans.slice(0, max));
  return (
    <span className={cn("font-mono text-label leading-relaxed text-primary", className)}>
      {items.map((item, i) => (
        <span key={i}>
          {item.label && <span className="text-muted">{item.label} </span>}
          <span className={i === 0 ? "font-semibold text-primary" : undefined}>{item.san}</span>
          {i < items.length - 1 ? " " : ""}
        </span>
      ))}
      {sans.length > max && <span className="text-muted"> …</span>}
    </span>
  );
}
