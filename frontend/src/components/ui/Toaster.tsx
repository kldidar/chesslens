import { CircleCheck, Info, OctagonAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useI18n } from "../../i18n/context";
import { cn } from "../../lib/format";
import { NOTICE_MS, useNotifications, type Notice } from "../../state/notifications";
import { iconButtonClass } from "./buttonStyles";

const ICON = { success: CircleCheck, info: Info, error: OctagonAlert } as const;
const ICON_INK = { success: "text-accent-ink", info: "text-secondary", error: "text-q-ink-blunder" } as const;

/** One notice. Its timer pauses while the pointer is over it or focus is inside it, so it can be read. */
function NoticeItem({ notice }: { notice: Notice }) {
  const { t } = useI18n();
  const dismiss = useNotifications((s) => s.dismiss);
  const remaining = useRef(NOTICE_MS[notice.tone]);
  const started = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  const pause = () => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    remaining.current -= Date.now() - started.current;
  };
  const resume = () => {
    if (timer.current !== undefined) return;
    started.current = Date.now();
    timer.current = window.setTimeout(() => dismiss(notice.id), Math.max(remaining.current, 1000));
  };

  useEffect(() => {
    resume();
    return pause;
    // The timer belongs to this notice only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice.id]);

  const Icon = ICON[notice.tone];
  return (
    <div
      onPointerEnter={pause}
      onPointerLeave={resume}
      onFocus={pause}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) resume();
      }}
      className="notice-enter pointer-events-auto flex w-full items-start gap-3 rounded-md border border-hairline bg-raised py-2.5 pr-2 pl-3.5 shadow-popover"
    >
      <Icon size={18} aria-hidden className={cn("mt-0.5 shrink-0", ICON_INK[notice.tone])} />
      <p className="min-w-0 flex-1 py-0.5 text-body-ui text-primary">{notice.message}</p>
      <button
        type="button"
        onClick={() => dismiss(notice.id)}
        aria-label={t("notice.dismiss")}
        title={t("notice.dismiss")}
        className={iconButtonClass("quiet", "sm")}
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Where notices appear: bottom right from 640 px, and above the tab bar on a phone (the shell sets
 * `--shell-bottom`). The two live regions exist before any notice, so screen readers announce what is added:
 * errors assertively, everything else politely.
 */
export function Toaster() {
  const { t } = useI18n();
  const notices = useNotifications((s) => s.notices);
  const errors = notices.filter((n) => n.tone === "error");
  const others = notices.filter((n) => n.tone !== "error");
  return (
    <section
      aria-label={t("notice.region")}
      className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--shell-bottom,0px)+1rem)] z-40 flex flex-col gap-2 sm:right-6 sm:left-auto sm:w-96"
    >
      <div role="alert" aria-live="assertive" aria-relevant="additions" className="flex flex-col gap-2">
        {errors.map((notice) => (
          <NoticeItem key={notice.id} notice={notice} />
        ))}
      </div>
      <div role="status" aria-live="polite" aria-relevant="additions" className="flex flex-col gap-2">
        {others.map((notice) => (
          <NoticeItem key={notice.id} notice={notice} />
        ))}
      </div>
    </section>
  );
}
