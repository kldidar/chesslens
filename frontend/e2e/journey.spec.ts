import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

/**
 * The core user journey against the real system: register → import a PGN → Stockfish analysis via
 * Celery → navigate board/graph/move list in sync → open a key moment → coach explanation → explore a
 * variation with a live engine probe → render an MP4 on the video worker → download the real file →
 * claim a side → Insights reports the single game as observations only → share the analysis with a public
 * link, open it signed-out, then turn the link off.
 */
test("import, analyse, navigate, inspect a key moment and explore", async ({ page, browser }) => {
  const email = `e2e-${Date.now()}@example.com`;
  // Section links come from the main navigation: pages with breadcrumbs repeat "Games".
  const nav = page.getByRole("navigation", { name: "Main" });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /See beyond/ })).toBeVisible();
  await page.getByRole("link", { name: "Create account" }).click();

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("a-long-e2e-password-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();
  await expect(page.getByText("No games yet")).toBeVisible();

  // Import the sample PGN.
  await page.getByRole("link", { name: "Import PGN" }).click();
  await page.getByRole("button", { name: "Use a sample game" }).click();
  await page.getByRole("button", { name: "Preview games" }).click();
  await expect(page.getByText(/1 game found/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Paul Morphy/ })).toBeChecked();
  await page.getByRole("button", { name: /Import 1 game/ }).click();

  // Workspace: replay works immediately; analysis runs on the real worker with real progress.
  await expect(page.getByRole("heading", { name: /Paul Morphy/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rd8#" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Game summary" })).toBeVisible({ timeout: 180_000 });

  const slider = page.getByRole("slider", { name: /Evaluation graph/ });
  await expect(slider).toBeVisible();

  // Keyboard navigation keeps board, move list and graph in sync.
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await expect(page.getByRole("button", { name: "First move" })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "2");
  await expect(page.locator('[aria-current="step"]')).toHaveText(/e5/);
  await page.keyboard.press("End");
  await expect(slider).toHaveAttribute("aria-valuenow", "33");

  // Clicking a move in the list moves the graph cursor.
  await page.getByRole("button", { name: /^Qb3/ }).click();
  await expect(slider).toHaveAttribute("aria-valuenow", "13");

  // Key moment → engine facts for that move.
  const moments = page.getByRole("heading", { name: "Key moments" }).locator("xpath=..").getByRole("button");
  await expect(moments.first()).toBeVisible();
  await moments.first().click();
  const moment = page.locator("section", { has: page.locator("#moment-heading") });
  await expect(moment).toBeVisible();
  await expect(moment.getByText("Before", { exact: true })).toBeVisible();
  const compare = moment.getByRole("radio", { name: "Played vs best" });
  if (await compare.isEnabled()) {
    await compare.click();
    await expect(compare).toHaveAttribute("aria-checked", "true");
    await expect(moment.getByText(/Engine preferred/)).toBeVisible();
  }

  // AI coach on Black's mistake 15…Nxd7 (no AI key in this environment → verified engine-based text).
  await page.getByRole("button", { name: /^Nxd7/ }).click();
  const coach = page.locator("section", { has: page.locator("#coach-heading") });
  await expect(coach).toBeVisible();
  await coach.getByRole("button", { name: "Explain this move" }).click();
  for (const title of [
    "What happened",
    "Why it was a mistake",
    "What to play instead",
    "What was overlooked",
    "How to improve",
  ]) {
    await expect(coach.getByText(title, { exact: true })).toBeVisible();
  }
  await expect(coach.getByText(/Difficulty to spot:/)).toBeVisible();
  await expect(coach.getByText(/checked against the Stockfish analysis/)).toBeVisible();
  await coach.getByRole("radio", { name: "Advanced" }).click();
  await expect(
    coach.getByText(/^Black played 15… Nxd7\. Before the move the engine rated the position as [+−-]?\d/),
  ).toBeVisible();

  // Explore: play 1. d4 from the starting position (click-click) and get a live Stockfish probe.
  await page.keyboard.press("Home");
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await expect(page.locator('#workspace-square-d2 [data-piece="wP"]')).toBeVisible();
  await page.waitForTimeout(400); // let the piece animation back to the start position finish
  await page.locator("#workspace-square-d2").click();
  await page.locator("#workspace-square-d4").click();
  await expect(page.getByText("Exploring from the start:")).toBeVisible();
  const engine = page.locator("section", { has: page.locator("#engine-heading") });
  await expect(engine.getByText("live probe")).toBeVisible();
  await expect(engine.locator("ol li").first()).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(page.getByText("Exploring from the start:")).toBeHidden();

  // Video: render a real MP4 of the key moments on the video worker, watch real progress, download it.
  await page.getByRole("link", { name: "Create video" }).click();
  await expect(page.getByRole("heading", { name: "Video studio" })).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill("Opera Game recap");
  await page.getByRole("radio", { name: /^1:1/ }).click();
  await page.getByRole("radio", { name: "Fast" }).click();
  const planSection = page.locator("section", { has: page.locator("#plan-heading") });
  await expect(planSection.getByRole("list", { name: "Featured moments" })).toBeVisible();
  await expect(planSection.getByText("15… Nxd7")).toBeVisible();
  await page.getByRole("button", { name: "Render MP4" }).click();
  const card = page.getByTestId("render-card").first();
  await expect(card.getByRole("heading", { name: "Opera Game recap" })).toBeVisible();
  await expect(card.getByText(/frames$/)).toBeVisible(); // real frame counter while rendering
  const download = card.getByRole("link", { name: /Download MP4/ });
  await expect(download).toBeVisible({ timeout: 180_000 });
  await expect(card.locator("video")).toHaveAttribute("src", /^\/api\/videos\/[0-9a-f-]+\/file\/$/);
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(file.suggestedFilename()).toBe("chesslens-opera-game-recap-square.mp4");
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(4, 8).toString("latin1")).toBe("ftyp"); // an MP4 container, not an image
  expect(bytes.length).toBeGreaterThan(50_000);

  // The library lists it; back on the dashboard the game shows as analysed.
  await nav.getByRole("link", { name: "Videos" }).click();
  // The studio shows the same title, so wait for the library itself before going on.
  await expect(page).toHaveURL(/\/videos$/);
  await expect(page.getByRole("heading", { name: "Opera Game recap" })).toBeVisible();
  await nav.getByRole("link", { name: "Games" }).click();
  await expect(
    page
      .getByRole("row", { name: /Paul Morphy/ })
      .getByText("Standard", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();

  // Insights only count games where the user's side is known; this account has no player aliases.
  await nav.getByRole("link", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "No analysed games yet" })).toBeVisible();
  await expect(page.getByText(/1 analysed game is waiting for your side to be known/)).toBeVisible();

  // Claim White in the game, then the single game shows up — as observations, never as a pattern.
  await nav.getByRole("link", { name: "Games" }).click();
  await page
    .getByRole("link", { name: /Paul Morphy/ })
    .first()
    .click();
  const sides = page.getByRole("radiogroup", { name: "Which side you played" });
  await sides.getByRole("radio", { name: "White" }).click();
  await expect(sides.getByRole("radio", { name: "White" })).toHaveAttribute("aria-checked", "true");
  await nav.getByRole("link", { name: "Insights" }).click();
  const sample = page.getByTestId("insights-sample");
  await expect(sample).toContainText("Based on 1 analysed game");
  await expect(sample).toContainText("one game is not enough to tell a habit from a one-off");
  await expect(page.getByText("A trend needs at least 8 analysed games; you have 1.")).toBeVisible();
  await expect(page.getByText("Not measured")).toBeVisible();
  await expect(page.getByText("Pattern", { exact: true })).toHaveCount(0);

  // Sharing: private until the owner makes a link; the public page works signed-out; turning it off is immediate.
  await nav.getByRole("link", { name: "Games" }).click();
  await page
    .getByRole("link", { name: /Paul Morphy/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Share" }).click();
  const panel = page.locator("#share-panel");
  await expect(panel.getByText("No public links for this game. It is private.")).toBeVisible();
  await panel.getByRole("combobox", { name: "Video" }).selectOption({ index: 1 }); // the MP4 rendered above
  await panel.getByRole("button", { name: "Create link" }).click();
  const shareField = panel.getByRole("textbox", { name: "Public link" });
  await expect(shareField).toHaveValue(/\/s\/[\w-]{20,}$/);
  const shareUrl = await shareField.inputValue();

  const visitor = await browser.newContext(); // no session cookie: a stranger with the link
  const guest = await visitor.newPage();
  await guest.goto(shareUrl);
  await expect(guest.getByRole("heading", { level: 1, name: /Paul Morphy/ })).toBeVisible();
  await expect(guest.getByText("Shared analysis · read-only")).toBeVisible();
  await guest.getByRole("button", { name: /^Nxd7/ }).click();
  const guestCoach = guest.locator("section", { has: guest.locator("#coach-heading") });
  await expect(guestCoach.getByText(/checked against the Stockfish analysis/)).toBeVisible();
  await expect(guestCoach.getByRole("button", { name: "Explain this move" })).toHaveCount(0);
  const videoSrc = await guest.locator("video").getAttribute("src");
  expect(videoSrc).toMatch(/^\/api\/public\/shares\/[\w-]+\/video\/$/);
  const origin = new URL(shareUrl).origin;
  const clip = await guest.request.get(`${origin}${videoSrc}`, { headers: { Range: "bytes=0-99" } });
  expect(clip.status()).toBe(206);
  expect((await clip.body()).subarray(4, 8).toString("latin1")).toBe("ftyp");
  expect([401, 403]).toContain((await guest.request.get(`${origin}/api/games/`)).status()); // nothing else is open

  await panel.getByRole("button", { name: "Turn off" }).click();
  await expect(panel.getByText("No public links for this game. It is private.")).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "This link isn't available" })).toBeVisible();
  await visitor.close();
});
