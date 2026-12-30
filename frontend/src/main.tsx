import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadMessages } from "./i18n/catalogue";
import { I18nProvider } from "./i18n/I18nProvider";
import { initialLocale } from "./i18n/locales";
import { ApiError } from "./lib/api";
import { startAppearance } from "./lib/appearance";
import { keys } from "./lib/queries";
import "./styles/index.css";

// public/appearance.js has already set the theme; this keeps it and the toolbar colour in step afterwards.
startAppearance();

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      // An expired session surfaces as not_authenticated on any query: drop the cached user so
      // RequireAuth sends the user to the sign-in page instead of showing broken screens.
      if (error instanceof ApiError && error.code === "not_authenticated") queryClient.setQueryData(keys.me, null);
    },
  }),
  defaultOptions: {
    queries: {
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
      refetchOnWindowFocus: false,
    },
  },
});

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");
const container = root;

// The reader's language is fetched before the first paint, so a Russian reader never sees English flash by.
// If the download fails the app starts in English and the provider tries again on the next switch.
const locale = initialLocale();
void loadMessages(locale)
  .catch(() => undefined)
  .then(() =>
    createRoot(container).render(
      <StrictMode>
        <I18nProvider locale={locale}>
          <QueryClientProvider client={queryClient}>
            <App />
          </QueryClientProvider>
        </I18nProvider>
      </StrictMode>,
    ),
  );
