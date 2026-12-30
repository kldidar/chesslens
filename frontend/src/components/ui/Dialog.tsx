import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import { IconButton } from "./Button";

/**
 * A modal dialog on the native <dialog> element, for a task that must interrupt (confirming a destructive
 * action, a short form that blocks the page). The browser traps focus, makes the page inert and closes on
 * Escape; focus returns to whatever opened it. A click on the backdrop closes it too.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  footer,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md";
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement;
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "dialog-enter m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-lg border border-hairline bg-surface p-0 text-primary shadow-popover",
        "backdrop:bg-sunken/80",
        size === "sm" ? "max-w-md" : "max-w-xl",
      )}
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-title">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 text-secondary">
              {description}
            </p>
          )}
        </div>
        <IconButton label={t("common.close")} icon={<X size={18} aria-hidden />} onClick={onClose} className="-mr-2" />
      </div>
      {children && <div className="px-6 pt-4">{children}</div>}
      {footer && <div className="mt-2 flex flex-wrap justify-end gap-2 px-6 pt-4 pb-5">{footer}</div>}
      {!footer && <div className="pb-5" />}
    </dialog>
  );
}
