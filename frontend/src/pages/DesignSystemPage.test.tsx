import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import type { Locale } from "../i18n/locales";
import { useNotifications } from "../state/notifications";
import DesignSystemPage from "./DesignSystemPage";

afterEach(() => {
  useNotifications.getState().clear();
  vi.restoreAllMocks();
});

function setup(locale: Locale = "en") {
  const router = createMemoryRouter([{ path: "/design", element: <DesignSystemPage /> }], {
    initialEntries: ["/design"],
  });
  // The gallery's language switch asks who is signed in: nobody, here.
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ error: { code: "not_authenticated", message: "" } }), { status: 401 }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nProvider locale={locale}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>,
  );
}

describe("DesignSystemPage", () => {
  it("has one page title and a section for every part of the system", () => {
    setup();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Design system" })).toBeInTheDocument();
    const sections = screen.getAllByRole("region");
    expect(sections.length).toBe(16);
    // Every entry in the contents points at a section that exists.
    const contents = screen.getByRole("navigation", { name: "On this page" });
    const links = within(contents).getAllByRole("link");
    expect(links).toHaveLength(sections.length);
    for (const link of links) {
      const id = link.getAttribute("href")?.slice(1) ?? "";
      expect(document.getElementById(id)).toHaveAccessibleName(link.textContent ?? "");
    }
  });

  it("shows the real components, working", async () => {
    setup();
    expect(screen.getByRole("radiogroup", { name: "Appearance" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Insights sections" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("progressbar", { name: "Analysis progress" })).toHaveAttribute("aria-valuenow", "62");
    await userEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    expect(screen.getByRole("dialog", { name: "Delete this game?" })).toBeInTheDocument();
  });

  it("shows the navigation parts: breadcrumbs, the language switch, the account menu and notices", async () => {
    setup();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Games" })).toBeInTheDocument();
    expect(within(crumbs).getByText("Paul Morphy vs Duke Karl / Count Isouard")).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("radiogroup", { name: "Language" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    const menu = screen.getByRole("menu", { name: "Account" });
    expect(menu).toHaveAccessibleDescription(/player@example\.com/);
    expect(within(menu).getByRole("group", { name: "Appearance" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    // The page sends the notice; the shell's Toaster shows it (Toaster.test.tsx).
    await userEvent.click(screen.getByRole("button", { name: "Show a notice" }));
    expect(useNotifications.getState().notices).toEqual([
      expect.objectContaining({ tone: "success", message: "Game deleted." }),
    ]);
  });

  it("says the chart is an illustration, not an analysis", () => {
    setup();
    expect(screen.getByText("An illustration of the chart roles, not an analysis.")).toBeInTheDocument();
  });

  it("is translated", () => {
    setup("ru");
    expect(screen.getByRole("heading", { level: 1, name: "Дизайн-система" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "На этой странице" })).toBeInTheDocument();
  });
});
