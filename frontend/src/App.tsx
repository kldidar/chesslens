import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Outlet, RouterProvider, useRouteError } from "react-router";
import { AppShell } from "./components/layout/AppShell";
import { RequireAuth } from "./components/layout/RequireAuth";
import { ErrorState, PageLoader } from "./components/ui/Feedback";
import { useI18n } from "./i18n/context";
import AuthPage from "./pages/AuthPage";
import NotFound from "./pages/NotFound";

const Landing = lazy(() => import("./pages/Landing"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ImportPage = lazy(() => import("./pages/ImportPage"));
const GameWorkspace = lazy(() => import("./pages/GameWorkspace"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const VideoStudio = lazy(() => import("./pages/VideoStudio"));
const VideosPage = lazy(() => import("./pages/VideosPage"));
const InsightsPage = lazy(() => import("./pages/InsightsPage"));
const PublicGame = lazy(() => import("./pages/PublicGame"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const DesignSystemPage = lazy(() => import("./pages/DesignSystemPage"));

function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

function RouteError() {
  const { t } = useI18n();
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="mx-auto max-w-lg p-8">
      <ErrorState error={error} title={t("page.crashed")} onRetry={() => window.location.reload()} />
    </div>
  );
}

const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    element: <Outlet />,
    children: [
      {
        path: "/",
        element: (
          <Page>
            <Landing />
          </Page>
        ),
      },
      // The design system's living reference (docs/design/DESIGN_SYSTEM.md): public, no data.
      {
        path: "/design",
        element: (
          <Page>
            <DesignSystemPage />
          </Page>
        ),
      },
      { path: "/login", element: <AuthPage mode="login" /> },
      { path: "/register", element: <AuthPage mode="register" /> },
      {
        path: "/forgot-password",
        element: (
          <Page>
            <ForgotPasswordPage />
          </Page>
        ),
      },
      // The emailed link; its uid and token are in the fragment (ADR-0013).
      {
        path: "/reset-password",
        element: (
          <Page>
            <ResetPasswordPage />
          </Page>
        ),
      },
      // Public, read-only page behind an explicit share link (no sign-in).
      {
        path: "/s/:token",
        element: (
          <Page>
            <PublicGame />
          </Page>
        ),
      },
      {
        element: (
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        ),
        errorElement: <RouteError />,
        children: [
          {
            path: "/dashboard",
            element: (
              <Page>
                <Dashboard />
              </Page>
            ),
          },
          {
            path: "/import",
            element: (
              <Page>
                <ImportPage />
              </Page>
            ),
          },
          {
            path: "/games/:gameId",
            element: (
              <Page>
                <GameWorkspace />
              </Page>
            ),
          },
          {
            path: "/games/:gameId/video",
            element: (
              <Page>
                <VideoStudio />
              </Page>
            ),
          },
          {
            path: "/videos",
            element: (
              <Page>
                <VideosPage />
              </Page>
            ),
          },
          {
            path: "/insights",
            element: (
              <Page>
                <InsightsPage />
              </Page>
            ),
          },
          {
            path: "/settings",
            element: (
              <Page>
                <SettingsPage />
              </Page>
            ),
          },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
