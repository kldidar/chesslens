import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "./ForgotPasswordPage";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(respond: () => Response) {
  document.cookie = "csrftoken=t; path=/";
  const requests: { url: string; body: unknown }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return respond();
  });
  const router = createMemoryRouter([{ path: "/forgot-password", element: <ForgotPasswordPage /> }], {
    initialEntries: ["/forgot-password"],
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return requests;
}

describe("ForgotPasswordPage", () => {
  it("confirms without saying whether the address has an account", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["ru-RU"]);
    const requests = setup(() => json({ status: "accepted" }, 202));
    await userEvent.type(screen.getByLabelText("Email"), " player@example.com ");
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "If an account uses player@example.com, an email with a reset link is on its way.",
    );
    expect(status).toHaveTextContent("works once, for one hour");
    expect(requests).toEqual([
      { url: "/api/auth/password-reset/", body: { email: "player@example.com", language: "ru" } },
    ]);
  });

  it("explains when the server cannot send email", async () => {
    const message =
      "Password reset by email is not set up on this server. Ask its administrator to reset your password.";
    setup(() => json({ error: { code: "password_reset_unavailable", message } }, 503));
    await userEvent.type(screen.getByLabelText("Email"), "player@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
