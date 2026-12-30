import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import type { Locale } from "../i18n/locales";
import DesignSystemPage from "./DesignSystemPage";

function setup(locale: Locale = "en") {
  const router = createMemoryRouter([{ path: "/design", element: <DesignSystemPage /> }], {
    initialEntries: ["/design"],
  });
  return render(
    <I18nProvider locale={locale}>
      <RouterProvider router={router} />
    </I18nProvider>,
  );
}

describe("DesignSystemPage", () => {
  it("has one page title and a section for every part of the system", () => {
    setup();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Design system" })).toBeInTheDocument();
    const sections = screen.getAllByRole("region");
    expect(sections.length).toBe(15);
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
