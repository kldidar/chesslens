import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChangePassword } from "./SettingsPage";

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function setup(respond: () => Response) {
  document.cookie = "csrftoken=t; path=/";
  const requests: { url: string; body: unknown }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return respond();
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChangePassword email="player@example.com" />
    </QueryClientProvider>,
  );
  return requests;
}

async function submit(current: string, next: string) {
  await userEvent.type(screen.getByLabelText("Current password"), current);
  await userEvent.type(screen.getByLabelText("New password"), next);
  await userEvent.click(screen.getByRole("button", { name: "Change password" }));
}

describe("ChangePassword", () => {
  it("sends both passwords, confirms, and clears the fields", async () => {
    const requests = setup(() => json(null, 204));
    await submit("correct-horse-battery", "a-brand-new-passphrase");
    expect(await screen.findByRole("status")).toHaveTextContent("Password changed");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("New password")).toHaveValue("");
    expect(requests).toEqual([
      {
        url: "/api/auth/password/",
        body: { current_password: "correct-horse-battery", new_password: "a-brand-new-passphrase" },
      },
    ]);
  });

  it("shows a wrong current password next to its field", async () => {
    setup(() =>
      json(
        {
          error: {
            code: "validation_error",
            message: "Some of the submitted data is invalid.",
            details: { current_password: ["The current password is incorrect."] },
          },
        },
        400,
      ),
    );
    await submit("a-guess", "a-brand-new-passphrase");
    expect(await screen.findByText("The current password is incorrect.")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
