import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

/**
 * Account recovery against the real stack (ADR-0013): forgot password → the worker emails a link → set a
 * new password → the old one stops working → sign in with the new one → the link works only once →
 * change the password again in Settings.
 *
 * The worker must write emails to files: start the Celery worker that serves the `default` queue with
 * `EMAIL_URL=filemail:////absolute/folder` (four slashes for an absolute path) and run this test with
 * `E2E_MAIL_DIR=/absolute/folder`. Without E2E_MAIL_DIR the test is skipped, and says why.
 */
const mailDir = process.env.E2E_MAIL_DIR;

test.skip(!mailDir, "Set E2E_MAIL_DIR to the folder the worker writes emails to (EMAIL_URL=filemail:////<folder>).");

/** Django writes the body as quoted-printable when lines are long, as they are with the link. */
function decodeQuotedPrintable(text: string): string {
  return text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

async function resetLinkFor(email: string, since: number): Promise<URL> {
  const folder = mailDir ?? "";
  for (let attempt = 0; attempt < 60; attempt += 1) {
    for (const name of await readdir(folder)) {
      const path = join(folder, name);
      if ((await stat(path)).mtimeMs < since) continue;
      const raw = await readFile(path, "utf8");
      if (!raw.includes(`To: ${email}`)) continue;
      const body = /quoted-printable/i.test(raw) ? decodeQuotedPrintable(raw) : raw;
      const link = /https?:\/\/\S+\/reset-password#uid=[\w-]+&token=[\w-]+/.exec(body)?.[0];
      if (link) return new URL(link);
    }
    await new Promise((resolve) => setTimeout(resolve, 500)); // the worker sends asynchronously
  }
  throw new Error(`No reset email for ${email} in ${folder}`);
}

test("forgot password, reset by email, sign in, change it in settings", async ({ page }) => {
  const email = `e2e-reset-${Date.now()}@example.com`;
  const [first, second, third] = ["a-long-e2e-password-42", "a-second-e2e-password-43", "a-third-e2e-password-44"];

  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(first);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();
  // Sign out lives in the account menu (SCREEN_MAP §2).
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: /See beyond/ })).toBeVisible();

  // Ask for a link. The page does not say whether the address has an account.
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  // The page loads on demand and the sign-in page, with its own Email field, stays until it arrives: wait for
  // it, or the address goes into the old field and the request is sent blank.
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  const requestedAt = Date.now() - 1_000;
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "If an account uses" })).toContainText(email);

  // Open the emailed link on this site; the page takes the uid and token out of the address bar.
  const link = await resetLinkFor(email, requestedAt);
  expect(link.pathname).toBe("/reset-password");
  await page.goto(`${link.pathname}${link.hash}`);
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password").fill(second);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText("Your password has been changed. Sign in with the new one.")).toBeVisible();

  // The old password stops working; the new one signs in.
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(first);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(second);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();

  // The link works only once.
  await page.goto(`${link.pathname}${link.hash}`);
  await page.getByLabel("New password").fill(third);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();

  // Signed in, the password can be changed in Settings; this session stays signed in.
  await page.goto("/settings");
  await page.getByLabel("Current password").fill(second);
  await page.getByLabel("New password").fill(third);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Password changed" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});
