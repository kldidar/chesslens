import { AlertTriangle } from "lucide-react";
import { useI18n } from "../../i18n/context";
import { useServiceStatus } from "../../lib/queries";

const MESSAGE = {
  unreachable: "status.unreachable",
  database: "status.database",
  redis: "status.redis",
  engine: "status.engine",
  ffmpeg: "status.ffmpeg",
} as const;

/**
 * A strip under the header that says which part of the server is unavailable, from the readiness check.
 * It stays silent while the server is healthy and while the first check is running. It is a polite status
 * region: it informs and blocks nothing, because pages that still work should stay usable.
 */
export function ServiceStatus() {
  const { t } = useI18n();
  const status = useServiceStatus();
  const problems = status.data ?? [];
  return (
    <div role="status" aria-label={t("status.label")}>
      {problems.length > 0 && (
        <div className="border-b border-q-inaccuracy/30 bg-q-inaccuracy/10">
          <ul className="mx-auto flex max-w-[1440px] flex-col gap-1 px-3 py-2 text-sm text-fog-100 sm:px-6">
            {problems.map((problem) => (
              <li key={problem} className="flex items-start gap-2">
                <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0 text-q-inaccuracy" />
                <span>{t(MESSAGE[problem])}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
