import { ButtonLink } from "../components/ui/Button";
import { useI18n } from "../i18n/context";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-body-ui text-accent-ink">404</p>
      <h1 className="text-page-title">{t("notFound.title")}</h1>
      <p className="text-secondary">{t("notFound.body")}</p>
      <ButtonLink to="/" variant="primary">
        {t("notFound.back")}
      </ButtonLink>
    </div>
  );
}
