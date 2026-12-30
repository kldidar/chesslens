import { Monitor, Moon, Sun } from "lucide-react";
import { useI18n } from "../../i18n/context";
import { APPEARANCES, useAppearance, type Appearance } from "../../lib/appearance";
import { Segmented } from "./Segmented";

/** The icon of each appearance, shared with the account menu. */
export const APPEARANCE_ICONS = { graphite: Moon, paper: Sun, system: Monitor } as const;

/**
 * Graphite, Paper or System (DESIGN_DIRECTION §2). The choice applies at once and is kept on this device.
 * `compact` shows icons only, with the names as tooltips and accessible names, for tight bars.
 */
export function AppearanceSwitch({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { t } = useI18n();
  const { appearance, setAppearance } = useAppearance();
  return (
    <Segmented<Appearance>
      label={t("appearance.label")}
      value={appearance}
      onChange={setAppearance}
      size={compact ? "sm" : "md"}
      className={className}
      options={APPEARANCES.map((value) => {
        const Icon = APPEARANCE_ICONS[value];
        const name = t(`appearance.${value}`);
        return {
          value,
          description: compact ? name : undefined,
          label: compact ? (
            <>
              <Icon size={14} aria-hidden />
              <span className="sr-only">{name}</span>
            </>
          ) : (
            <>
              <Icon size={14} aria-hidden />
              {name}
            </>
          ),
        };
      })}
    />
  );
}
