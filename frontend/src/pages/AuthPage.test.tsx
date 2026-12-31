import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import AuthPage from "./AuthPage";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(register: () => Response) {
  document.cookie = "csrftoken=t; path=/";
  const sent: { body: unknown; language: string | null }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (String(input) === "/api/auth/me/") return json({ error: { code: "not_authenticated", message: "" } }, 401);
    sent.push({
      body: JSON.parse(String(init?.body)),
      language: new Headers(init?.headers).get("Accept-Language"),
    });
    return register();
  });
  const router = createMemoryRouter(
    [
      { path: "/register", element: <AuthPage mode="register" /> },
      { path: "/dashboard", element: <h1>Library</h1> },
    ],
    { initialEntries: ["/register"] },
  );
  render(
    <I18nProvider locale="ru">
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>,
  );
  return sent;
}

async function signUp() {
  await userEvent.type(await screen.findByLabelText("Электронная почта"), "new@example.com");
  await userEvent.type(screen.getByLabelText("Пароль"), "password1234");
  await userEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
}

describe("AuthPage, sign-up", () => {
  it("creates the account in the language of the page", async () => {
    const sent = setup(() =>
      json({ email: "new@example.com", display_name: "", language: "ru", player_aliases: [] }, 201),
    );
    await signUp();
    expect(await screen.findByRole("heading", { name: "Library" })).toBeInTheDocument();
    expect(sent).toEqual([
      {
        body: { email: "new@example.com", password: "password1234", display_name: "", language: "ru" },
        language: "ru",
      },
    ]);
  });

  it("shows the server's password rule next to the password, in the reader's language (F-11-2)", async () => {
    setup(() =>
      json(
        {
          error: {
            code: "validation_error",
            message: "Some of the submitted data is invalid.",
            details: { password: ["Введённый пароль слишком широко распространён."] },
          },
        },
        400,
      ),
    );
    await signUp();
    const rule = await screen.findByText("Введённый пароль слишком широко распространён.");
    expect(rule.closest("p")).toHaveAttribute("id", "password-error");
    expect(screen.getByLabelText("Пароль")).toHaveAttribute("aria-invalid", "true");
  });
});
