import { useI18n } from "../../i18n/context";
import { LOCALES, type Locale } from "../../i18n/locales";
import { Segmented } from "../ui/Segmented";
import { useChooseLanguage } from "./language";

/**
 * English or Russian, on every screen (ADR-0009, SCREEN_MAP §2). The codes are shown; each option's name is read
 * in its own language.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t, locale } = useI18n();
  const choose = useChooseLanguage();
  return (
    <Segmented<Locale>
      label={t("language.label")}
      value={locale}
      onChange={choose}
      size="sm"
      className={className}
      options={LOCALES.map((code) => ({
        value: code,
        label: (
          <>
            <span aria-hidden>{code.toUpperCase()}</span>
            <span className="sr-only" lang={code}>
              {t(`language.name.${code}`)}
            </span>
          </>
        ),
      }))}
    />
  );
}
