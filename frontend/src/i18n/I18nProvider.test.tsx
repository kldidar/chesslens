import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { forgetLoadedMessages, loadMessages, messagesFor } from "./catalogue";
import { useI18n } from "./context";
import { I18nProvider } from "./I18nProvider";

function Probe() {
  const { locale, t, setLocale } = useI18n();
  return (
    <button type="button" onClick={() => setLocale(locale === "en" ? "ru" : "en")}>
      {t("common.tryAgain")}
    </button>
  );
}

afterEach(async () => {
  await loadMessages("ru");
  window.localStorage.clear();
  document.documentElement.lang = "en";
});

describe("I18nProvider", () => {
  it("is English outside a provider", () => {
    render(<Probe />);
    expect(screen.getByRole("button")).toHaveTextContent("Try again");
  });

  it("sets the page language and title, and switches language on request", () => {
    render(
      <I18nProvider locale="ru">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("Попробовать снова");
    expect(document.documentElement.lang).toBe("ru");
    expect(document.title).toBe("ChessLens — смотрите дальше ходов");

    act(() => screen.getByRole("button").click());
    expect(screen.getByRole("button")).toHaveTextContent("Try again");
    expect(document.documentElement.lang).toBe("en");
    expect(window.localStorage.getItem("chesslens.locale")).toBe("en");
  });

  it("stays in English until a language's messages have loaded, then switches whole", async () => {
    forgetLoadedMessages();
    expect(messagesFor("ru")).toBeUndefined();
    render(
      <I18nProvider locale="ru">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("Try again");
    expect(document.documentElement.lang).toBe("en");
    expect(await screen.findByText("Попробовать снова")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("ru");
  });
});
