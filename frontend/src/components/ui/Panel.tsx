import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/format";

/**
 * A region of a screen: the surface step and a hairline, no shadow (DESIGN_DIRECTION §5). An optional
 * header holds the title and the panel's own actions, above a hairline. Panels are not nested; inside a
 * panel, group with space and hairlines instead.
 */
export function Panel({
  title,
  level = 2,
  actions,
  flush = false,
  className,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title?: ReactNode;
  level?: 2 | 3;
  actions?: ReactNode;
  /** No padding around the body, for lists and tables that run edge to edge. */
  flush?: boolean;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className={cn("panel min-w-0", className)} {...rest}>
      {(title || actions) && (
        <header className="flex min-h-11 items-center justify-between gap-3 border-b border-hairline px-4 py-2">
          {title && <Heading className="text-title-sm">{title}</Heading>}
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? undefined : "p-4"}>{children}</div>
    </section>
  );
}
