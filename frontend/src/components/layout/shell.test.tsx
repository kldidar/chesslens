import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useMemo } from "react";
import { createMemoryRouter, Outlet, RouterProvider, type RouteObject } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nProvider";
import type { Locale } from "../../i18n/locales";
import { SOURCE_URL } from "../../lib/links";
import type { User } from "../../lib/types";
import { useNotifications } from "../../state/notifications";
import { AppShell } from "./AppShell";
import { PublicShell } from "./PublicShell";
import { RouteEffects, type RouteHandle } from "./RouteEffects";
import { sectionOf, useStudioBar } from "./shell";

const USER: User = {
  email: "player@example.com",
  display_name: "A. Player",
  player_aliases: [],
  explanation_level: "intermediate",
  board_theme: "ivory",
  language: "",
  date_joined: "2026-12-01T10:00:00Z",
};

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const failure = (code: string, status: number) => json({ error: { code, message: "" } }, status);

type Handler = (body: unknown) => Response | Promise<Response>;
interface Call {
  method: string;
  url: string;
  body: unknown;
}

/** A fake API: answers by method and path, and records every call. */
function api(handlers: Record<string, Handler>): Call[] {
  const calls: Call[] = [];
  const all: Record<string, Handler> = {
    "GET /api/health/ready/": () => json({ status: "ok", components: {} }),
    ...handlers,
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const method = init?.method ?? "GET";
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, url, body });
    const handler = all[`${method} ${url}`];
    return handler ? handler(body) : failure("not_found", 404);
  });
  return calls;
}

const flipBoard = vi.fn();

function StudioPage() {
  const config = useMemo(
    () => ({
      title: "Paul Morphy vs Duke Karl",
      back: { to: "/dashboard", label: "All games" },
      actions: [{ id: "flip", label: "Flip board", onSelect: flipBoard }],
    }),
    [],
  );
  useStudioBar(config);
  return <h1>Studio page</h1>;
}

const named = (title: RouteHandle["title"]): RouteHandle => ({ title });

const routes: RouteObject[] = [
  {
    element: (
      <>
        <RouteEffects />
        <Outlet />
      </>
    ),
    children: [
      {
        path: "/",
        element: (
          <PublicShell>
            <h1>Landing page</h1>
          </PublicShell>
        ),
      },
      {
        path: "/login",
        handle: named((t) => t("title.signIn")),
        element: (
          <PublicShell>
            <h1>Sign-in page</h1>
          </PublicShell>
        ),
      },
      {
        path: "/shared",
        element: (
          <PublicShell appearance>
            <h1>Shared page</h1>
          </PublicShell>
        ),
      },
      {
        element: <AppShell />,
        children: [
          { path: "/dashboard", element: <h1>Library page</h1>, handle: named((t) => t("nav.games")) },
          { path: "/games/:id", element: <StudioPage />, handle: named((t) => t("title.game")) },
          { path: "/settings", element: <h1>Settings page</h1>, handle: named((t) => t("nav.settings")) },
        ],
      },
    ],
  },
];

function setup(path: string, locale: Locale = "en") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nProvider locale={locale}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>,
  );
  return router;
}

beforeEach(() => {
  document.cookie = "csrftoken=t; path=/";
});

afterEach(() => {
  act(() => useNotifications.getState().clear());
  window.localStorage.clear();
  document.documentElement.lang = "en";
  document.documentElement.dataset.theme = "graphite";
  flipBoard.mockReset();
});

describe("sectionOf", () => {
  it("puts a game and its video under Games, and knows no section for Settings", () => {
    expect(sectionOf("/dashboard")).toBe("/dashboard");
    expect(sectionOf("/games/42")).toBe("/dashboard");
    expect(sectionOf("/games/42/video")).toBe("/dashboard");
    expect(sectionOf("/import")).toBe("/import");
    expect(sectionOf("/videos")).toBe("/videos");
    expect(sectionOf("/settings")).toBeNull();
  });
});

describe("AppShell", () => {
  it("shows the four sections in the top bar and the tab bar, marking the current one", async () => {
    api({ "GET /api/auth/me/": () => json(USER) });
    setup("/games/7");
    expect(await screen.findByRole("heading", { name: "Studio page" })).toBeInTheDocument();
    const navs = screen.getAllByRole("navigation", { name: "Main" });
    expect(navs).toHaveLength(2); // the top bar (from 768 px) and the tab bar (below it); CSS shows one
    for (const nav of navs) {
      expect(
        within(nav)
          .getAllByRole("link")
          .map((link) => link.textContent),
      ).toEqual(["Games", "Import", "Insights", "Videos"]);
      expect(within(nav).getByRole("link", { name: "Games" })).toHaveAttribute("aria-current", "page");
      expect(within(nav).getByRole("link", { name: "Import" })).not.toHaveAttribute("aria-current");
    }
  });

  it("draws its frame before the session check ends", () => {
    api({ "GET /api/auth/me/": () => new Promise<Response>(() => undefined) });
    setup("/dashboard");
    expect(screen.getByRole("link", { name: "ChessLens home" })).toBeInTheDocument();
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(2);
    expect(screen.getByRole("radiogroup", { name: "Language" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Library page" })).toBeNull();
  });

  it("sends a signed-out visitor to sign in, remembering the page", async () => {
    api({ "GET /api/auth/me/": () => failure("not_authenticated", 401) });
    const router = setup("/dashboard");
    expect(await screen.findByRole("heading", { name: "Sign-in page" })).toBeInTheDocument();
    expect(router.state.location.search).toBe("?next=%2Fdashboard");
  });

  it("puts Settings, Appearance and Sign out in the account menu, under the name and email", async () => {
    const calls = api({ "GET /api/auth/me/": () => json(USER), "POST /api/auth/logout/": () => json(null, 204) });
    const router = setup("/dashboard");
    await userEvent.click(await screen.findByRole("button", { name: "Account" }));
    const menu = screen.getByRole("menu", { name: "Account" });
    expect(menu).toHaveAccessibleDescription("A. Player player@example.com");
    const appearance = within(menu).getByRole("group", { name: "Appearance" });
    expect(within(appearance).getByRole("menuitemradio", { name: "Graphite" })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(within(appearance).getByRole("menuitemradio", { name: "Paper" }));
    expect(document.documentElement.dataset.theme).toBe("paper");

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Settings" }));
    expect(await screen.findByRole("heading", { name: "Settings page" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/settings");

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Landing page" })).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST" && c.url === "/api/auth/logout/")).toBe(true);
  });

  it("opens the account menu from the keyboard and returns focus to its button", async () => {
    api({ "GET /api/auth/me/": () => json(USER) });
    setup("/dashboard");
    const button = await screen.findByRole("button", { name: "Account" });
    button.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("says so when signing out could not reach the server", async () => {
    api({ "GET /api/auth/me/": () => json(USER), "POST /api/auth/logout/": () => failure("internal_error", 500) });
    setup("/dashboard");
    await userEvent.click(await screen.findByRole("button", { name: "Account" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Landing page" })).toBeInTheDocument();
    expect(await within(screen.getByRole("alert")).findByText(/your session may still be open/)).toBeInTheDocument();
  });

  it("gives a studio screen its own bar: back, the title and More, with the language inside", async () => {
    api({ "GET /api/auth/me/": () => json(USER) });
    setup("/games/7");
    const back = await screen.findByRole("link", { name: "All games" });
    expect(back).toHaveAttribute("href", "/dashboard");
    const bar = back.closest("header") as HTMLElement;
    expect(bar).toHaveTextContent("Paul Morphy vs Duke Karl");
    // Below 640 px the top bar and the tab bar step aside for it.
    const topBar = screen.getByRole("link", { name: "ChessLens home" }).closest("header");
    expect(topBar).toHaveClass("max-sm:hidden");
    const tabBar = screen.getAllByRole("navigation", { name: "Main" }).find((nav) => nav.closest("header") === null);
    expect(tabBar).toHaveClass("max-sm:hidden");

    await userEvent.click(within(bar).getByRole("button", { name: "More" }));
    const menu = screen.getByRole("menu", { name: "More" });
    const language = within(menu).getByRole("group", { name: "Language" });
    expect(within(language).getByRole("menuitemradio", { name: "English" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Flip board" }));
    expect(flipBoard).toHaveBeenCalledTimes(1);
  });

  it("drops the studio bar when the studio screen is left", async () => {
    api({ "GET /api/auth/me/": () => json(USER) });
    const router = setup("/games/7");
    expect(await screen.findByRole("link", { name: "All games" })).toBeInTheDocument();
    await act(() => router.navigate("/dashboard"));
    expect(await screen.findByRole("heading", { name: "Library page" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "All games" })).toBeNull();
    expect(screen.getByRole("link", { name: "ChessLens home" }).closest("header")).not.toHaveClass("max-sm:hidden");
  });
});

describe("language", () => {
  it("switches the interface and saves the choice on the account", async () => {
    const calls = api({
      "GET /api/auth/me/": () => json(USER),
      "PATCH /api/auth/me/": (body) => json({ ...USER, ...(body as object) }),
    });
    setup("/dashboard");
    await screen.findByRole("heading", { name: "Library page" });
    await userEvent.click(screen.getByRole("radio", { name: "Русский" }));
    expect(await screen.findAllByRole("link", { name: "Партии" })).toHaveLength(2);
    expect(document.documentElement.lang).toBe("ru");
    await waitFor(() =>
      expect(calls).toContainEqual({ method: "PATCH", url: "/api/auth/me/", body: { language: "ru" } }),
    );
    expect(window.localStorage.getItem("chesslens.locale")).toBe("ru");
  });

  it("keeps the new language on this device and says when the account could not be updated", async () => {
    api({ "GET /api/auth/me/": () => json(USER), "PATCH /api/auth/me/": () => failure("internal_error", 500) });
    setup("/dashboard");
    await screen.findByRole("heading", { name: "Library page" });
    await userEvent.click(screen.getByRole("radio", { name: "Русский" }));
    expect(
      await within(screen.getByRole("alert")).findByText(
        "Язык изменён на этом устройстве, но сохранить его в аккаунте не удалось.",
      ),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("ru");
  });

  it("follows the language saved on the account when the session starts", async () => {
    api({ "GET /api/auth/me/": () => json({ ...USER, language: "ru" }) });
    setup("/dashboard", "en");
    expect(await screen.findAllByRole("link", { name: "Партии" })).toHaveLength(2);
  });

  it("leaves the device's language alone for an account without one", async () => {
    const calls = api({ "GET /api/auth/me/": () => json(USER) });
    setup("/dashboard", "ru");
    expect(await screen.findAllByRole("link", { name: "Партии" })).toHaveLength(2);
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("is only stored on the device when nobody is signed in", async () => {
    const calls = api({ "GET /api/auth/me/": () => failure("not_authenticated", 401) });
    setup("/");
    await screen.findByRole("link", { name: "Sign in" });
    await userEvent.click(screen.getByRole("radio", { name: "Русский" }));
    expect(await screen.findByRole("link", { name: "Войти" })).toBeInTheDocument();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });
});

describe("RouteEffects", () => {
  it("names the page in the window title, in the interface language", async () => {
    api({
      "GET /api/auth/me/": () => json(USER),
      "PATCH /api/auth/me/": (body) => json({ ...USER, ...(body as object) }),
    });
    setup("/dashboard");
    await screen.findByRole("heading", { name: "Library page" });
    expect(document.title).toBe("Games — ChessLens");
    await userEvent.click(screen.getByRole("radio", { name: "Русский" }));
    await waitFor(() => expect(document.title).toBe("Партии — ChessLens"));
  });

  it("uses the product's title on a page without a name", async () => {
    api({ "GET /api/auth/me/": () => failure("not_authenticated", 401) });
    setup("/");
    await screen.findByRole("heading", { name: "Landing page" });
    expect(document.title).toBe("ChessLens — See beyond the moves");
  });

  it("moves focus to the content after a navigation, not on the first load", async () => {
    api({ "GET /api/auth/me/": () => json(USER) });
    const router = setup("/dashboard");
    await screen.findByRole("heading", { name: "Library page" });
    expect(document.activeElement).toBe(document.body);
    await act(() => router.navigate("/settings"));
    await screen.findByRole("heading", { name: "Settings page" });
    expect(document.activeElement).toBe(document.getElementById("main"));
  });
});

describe("PublicShell", () => {
  it("offers sign-in, an account, how it works and the source to a visitor", async () => {
    api({ "GET /api/auth/me/": () => failure("not_authenticated", 401) });
    setup("/");
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/register");
    const site = screen.getByRole("navigation", { name: "ChessLens" });
    expect(within(site).getByRole("link", { name: "How it works" })).toHaveAttribute("href", "/#how-it-works");
    expect(within(site).getByRole("link", { name: "Open source" })).toHaveAttribute("href", SOURCE_URL);
    const footer = screen.getByRole("navigation", { name: "About ChessLens" });
    expect(within(footer).getByRole("link", { name: "Third-party licences" })).toHaveAttribute(
      "href",
      "/third-party-licenses.txt",
    );
    expect(within(footer).getByRole("link", { name: "Design system" })).toHaveAttribute("href", "/design");
    expect(screen.getAllByRole("radiogroup", { name: "Appearance" })).toHaveLength(1); // the footer's
  });

  it("leaves out the button for the page it is on", async () => {
    api({ "GET /api/auth/me/": () => failure("not_authenticated", 401) });
    setup("/login");
    expect(await screen.findByRole("link", { name: "Create account" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(document.title).toBe("Sign in — ChessLens");
  });

  it("takes a signed-in visitor to their games", async () => {
    api({ "GET /api/auth/me/": () => json(USER) });
    setup("/");
    expect(await screen.findByRole("link", { name: "Open your games" })).toHaveAttribute("href", "/dashboard");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("puts the Appearance switch in the bar of a page read for a while", async () => {
    api({ "GET /api/auth/me/": () => failure("not_authenticated", 401) });
    setup("/shared");
    await screen.findByRole("heading", { name: "Shared page" });
    const bar = screen.getByRole("link", { name: "ChessLens home" }).closest("header") as HTMLElement;
    expect(within(bar).getByRole("radiogroup", { name: "Appearance" })).toBeInTheDocument();
  });
});
