import { ButtonLink } from "../components/ui/Button";
import { useI18n } from "../i18n/context";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-sm text-lens-400">404</p>
      <h1 className="font-display text-4xl">{t("notFound.title")}</h1>
      <p className="text-fog-300">{t("notFound.body")}</p>
      <ButtonLink to="/" variant="primary">
        {t("notFound.back")}
      </ButtonLink>
    </div>
  );
}
