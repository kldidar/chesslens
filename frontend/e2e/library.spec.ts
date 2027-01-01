import { expect, test } from "@playwright/test";

/** The library against the real server: filters, a partly known date, a name, the phone layout, deleting (Day 16). */
const PGN = [
  ["Morphy", "1858.??.??", "1-0"],
  ["Carlsen", "2024.03.05", "0-1"],
  ["Giri", "2024.06.01", "1/2-1/2"],
]
  .map(
    ([white, date, result]) =>
      `[Event "Club"]\n[White "${white}"]\n[Black "Opponent"]\n[Date "${date}"]\n[Result "${result}"]\n\n1. e4 e5 ${result}\n`,
  )
  .join("\n");

test("finds, names and deletes games", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(`e2e-library-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("a-long-e2e-password-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("No games yet")).toBeVisible();
  await page.goto("/import");
  await page.getByLabel("PGN text").fill(PGN);
  await page.getByRole("button", { name: "Preview games" }).click();
  await page.getByRole("button", { name: "Import 3 games" }).click();

  const rows = page.getByRole("table", { name: "Games" }).getByRole("row", { name: /Opponent/ });
  await expect(rows).toHaveCount(3);
  await page.getByLabel("From").fill("1858-05-01");
  await page.getByLabel("To", { exact: true }).fill("1900-01-01");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Morphy");

  // Back from a game returns to the same filtered list. The click lands on the row, not on the link's text.
  const result = (await rows.getByRole("cell", { name: "1-0", exact: true }).boundingBox())!;
  await page.mouse.click(result.x + result.width / 2, result.y + result.height / 2);
  await expect(page.getByRole("heading", { name: /Morphy/ })).toBeVisible();
  await page.goBack();
  await expect(rows).toHaveCount(1);
  await page.getByLabel("From").fill("");
  await page.getByLabel("To", { exact: true }).fill("");
  await expect(rows).toHaveCount(3);

  await page.getByRole("button", { name: "More for Carlsen vs Opponent" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await page.keyboard.type("Lost endgame");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Lost endgame · Carlsen vs Opponent" })).toBeVisible();
  await page.getByRole("searchbox").fill("endgame");
  await expect(rows).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(rows.getByText("Not analysed yet").filter({ visible: true })).toHaveCount(1);
  await page.getByRole("button", { name: "More for Carlsen vs Opponent" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete game" }).click();
  await expect(page.getByText("No games match")).toBeVisible();
  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(rows).toHaveCount(2);
});
