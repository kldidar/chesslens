import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useI18n } from "../../i18n/context";
import { useMe } from "../../lib/queries";
import { ErrorState, PageLoader } from "../ui/Feedback";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <PageLoader />;
  if (me.isError) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <ErrorState error={me.error} title={t("page.unreachable")} onRetry={() => void me.refetch()} />
      </div>
    );
  }
  if (!me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}
