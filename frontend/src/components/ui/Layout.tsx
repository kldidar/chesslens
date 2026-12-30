import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/format";

/**
 * Layout primitives (docs/design/DESIGN_SYSTEM.md §4). Space follows meaning: tight inside a group, wider
 * between groups. The gaps are steps of the 4 px scale.
 */

const GAPS = {
  1: "gap-1",
  2: "gap-2",
  3: "gap-3",
  4: "gap-4",
  6: "gap-6",
  8: "gap-8",
  12: "gap-12",
} as const;
export type Gap = keyof typeof GAPS;

type BoxProps = HTMLAttributes<HTMLElement> & { as?: ElementType; gap?: Gap };

/** The page's content column: at most 1440 px, with 16 / 24 / 32 px gutters by breakpoint. */
export function Container({ as: Tag = "div", className, ...rest }: Omit<BoxProps, "gap">) {
  return <Tag className={cn("mx-auto w-full max-w-content px-4 sm:px-6 lg:px-8", className)} {...rest} />;
}

/** Children in a column. */
export function Stack({ as: Tag = "div", gap = 4, className, ...rest }: BoxProps) {
  return <Tag className={cn("flex flex-col", GAPS[gap], className)} {...rest} />;
}

/** Children in a row that wraps: buttons, badges, filters. */
export function Cluster({ as: Tag = "div", gap = 2, className, ...rest }: BoxProps) {
  return <Tag className={cn("flex flex-wrap items-center", GAPS[gap], className)} {...rest} />;
}

/**
 * The top of a page: its title (the page's only h1), an optional count and description, and the page's
 * actions. No label above the title: the title carries its own weight (DESIGN_DIRECTION §12).
 */
export function PageHeader({
  title,
  count,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="min-w-0 max-w-reading">
        <h1 className="text-page-title text-balance">
          {title}
          {count !== undefined && <span className="ml-2 text-title-sm font-normal text-muted">{count}</span>}
        </h1>
        {description && <p className="mt-2 text-body text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A key on the keyboard, for shortcut hints. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-control px-1 font-mono text-mono-sm text-secondary">
      {children}
    </kbd>
  );
}
