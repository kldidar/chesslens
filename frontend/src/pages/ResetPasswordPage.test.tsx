import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import ResetPasswordPage from "./ResetPasswordPage";

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function SignInStub() {
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  return <p>sign-in page, notice: {notice ?? "none"}</p>;
}

function setup(entry: string, respond: () => Response) {
  document.cookie = "csrftoken=t; path=/";
  const requests: { url: string; body: unknown }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return respond();
  });
  const router = createMemoryRouter(
    [
      { path: "/reset-password", element: <ResetPasswordPage /> },
      { path: "/login", element: <SignInStub /> },
    ],
    { initialEntries: [entry] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, requests };
}

describe("ResetPasswordPage", () => {
  it("takes the link out of the address bar, sets the password and sends the user to sign in", async () => {
    const { router, requests } = setup("/reset-password#uid=MQ&token=cmt3sz-0123abcd", () => json(null, 204));
    await waitFor(() => expect(router.state.location.hash).toBe(""));

    await userEvent.type(screen.getByLabelText("New password"), "a-brand-new-passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));

    expect(await screen.findByText("sign-in page, notice: password-reset")).toBeInTheDocument();
    expect(requests).toEqual([
      {
        url: "/api/auth/password-reset/confirm/",
        body: { uid: "MQ", token: "cmt3sz-0123abcd", password: "a-brand-new-passphrase" },
      },
    ]);
  });

  it("asks for a new link when the link is incomplete, without calling the server", () => {
    const { requests } = setup("/reset-password", () => json({}));
    expect(screen.getByRole("heading", { name: "This link is incomplete" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password");
    expect(requests).toEqual([]);
  });

  it("says when a link was used or has expired", async () => {
    const message = "This reset link is invalid or has expired. Request a new one.";
    setup("/reset-password#uid=MQ&token=old", () => json({ error: { code: "invalid_reset_link", message } }, 400));
    await userEvent.type(screen.getByLabelText("New password"), "a-brand-new-passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByRole("heading", { name: "This link no longer works" })).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("shows a rejected password next to the field and keeps the form", async () => {
    setup("/reset-password#uid=MQ&token=abc", () =>
      json(
        {
          error: {
            code: "validation_error",
            message: "Some of the submitted data is invalid.",
            details: { password: ["This password is too common."] },
          },
        },
        400,
      ),
    );
    await userEvent.type(screen.getByLabelText("New password"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByText("This password is too common.")).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toHaveAttribute("aria-invalid", "true");
  });
});
