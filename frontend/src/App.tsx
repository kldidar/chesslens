import { lazy, Suspense, type ReactNode } from "react";
import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  useMatches,
  useRouteError,
  type RouteObject,
} from "react-router";
import { AppShell } from "./components/layout/AppShell";
import { PublicShell } from "./components/layout/PublicShell";
import { RouteEffects, type RouteHandle } from "./components/layout/RouteEffects";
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

/** A lazily loaded page. Its spinner waits 200 ms, so a quick load shows nothing at all. */
function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader delayMs={200} />}>{children}</Suspense>;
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

/** Every page: the window title, focus after navigation, scroll position, the account's language. */
function Root() {
  return (
    <>
      <RouteEffects />
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

/** The public pages share one frame, so moving between them keeps the bar in place. */
function PublicLayout() {
  const appearance = useMatches().some((m) => (m.handle as RouteHandle | undefined)?.appearance);
  return (
    <PublicShell appearance={appearance}>
      <Outlet />
    </PublicShell>
  );
}

function route(path: string, element: ReactNode, handle: RouteHandle = {}): RouteObject {
  return { path, element: <Page>{element}</Page>, handle };
}

/** Two frames, public and signed in; each page is lazily loaded and named for the window title. */
const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    element: <Root />,
    children: [
      {
        element: <PublicLayout />,
        errorElement: <RouteError />,
        children: [
          route("/", <Landing />),
          route("/login", <AuthPage mode="login" />, { title: (t) => t("title.signIn") }),
          route("/register", <AuthPage mode="register" />, { title: (t) => t("title.register") }),
          route("/forgot-password", <ForgotPasswordPage />, { title: (t) => t("title.forgotPassword") }),
          // The emailed link; its uid and token are in the fragment (ADR-0013).
          route("/reset-password", <ResetPasswordPage />, { title: (t) => t("title.resetPassword") }),
          // Public, read-only page behind an explicit share link (no sign-in).
          route("/s/:token", <PublicGame />, { title: (t) => t("title.sharedGame"), appearance: true }),
          // The design system's living reference (docs/design/DESIGN_SYSTEM.md): public, no data.
          route("/design", <DesignSystemPage />, { title: (t) => t("title.design"), appearance: true }),
          route("*", <NotFound />, { title: (t) => t("title.notFound") }),
        ],
      },
      {
        element: <AppShell />,
        errorElement: <RouteError />,
        children: [
          route("/dashboard", <Dashboard />, { title: (t) => t("nav.games") }),
          route("/import", <ImportPage />, { title: (t) => t("nav.import") }),
          route("/games/:gameId", <GameWorkspace />, { title: (t) => t("title.game") }),
          route("/games/:gameId/video", <VideoStudio />, { title: (t) => t("title.videoStudio") }),
          route("/videos", <VideosPage />, { title: (t) => t("nav.videos") }),
          route("/insights", <InsightsPage />, { title: (t) => t("nav.insights") }),
          route("/settings", <SettingsPage />, { title: (t) => t("nav.settings") }),
        ],
      },
    ],
  },
];

const router = createBrowserRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}
