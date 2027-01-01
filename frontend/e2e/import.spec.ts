import { expect, test, type Page } from "@playwright/test";

/**
 * The import page against the real server: files that cannot be read, a file of several games, and the layout on
 * a phone, which component tests cannot see (Day 15).
 */
const GOOD = (white: string) =>
  `[Event "Club"]\n[White "${white}"]\n[Black "Bob"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *\n`;
const ILLEGAL = `[Event "Club"]\n[White "Carol"]\n[Black "Dan"]\n[Result "*"]\n\n1. e4 e5 2. Ke4 *\n`;

function pgn(name: string, content: string | Buffer) {
  return { name, mimeType: "application/x-chess-pgn", buffer: Buffer.from(content) };
}

async function openImport(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(`e2e-import-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("a-long-e2e-password-42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();
  await page.goto("/import");
  await expect(page.getByLabel("PGN text")).toBeVisible();
}

test("explains files it cannot import, then imports the good games of a mixed file", async ({ page }) => {
  const crashes: string[] = [];
  page.on("pageerror", (error) => crashes.push(error.message));
  await openImport(page);

  await page.getByRole("radio", { name: "Upload file" }).click();
  const input = page.getByLabel("PGN file");
  for (const [file, message] of [
    [pgn("photo.png", "x"), "Choose a .pgn or .txt file."],
    [pgn("binary.pgn", Buffer.from([0, 1, 2, 3, 0, 255])), "This file is not readable PGN text."],
    [pgn("empty.pgn", ""), "The PGN is empty."],
    [pgn("notes.txt", "Shopping list: milk, bread."), "No chess games were found in this text."],
    [pgn("huge.pgn", GOOD("Alice").repeat(15_000)), "That file is larger than 1 MB."],
  ] as const) {
    await input.setInputFiles(file);
    await expect(page.getByRole("main").getByRole("alert")).toContainText(message);
  }

  await input.setInputFiles(pgn("club.pgn", [GOOD("Alice"), ILLEGAL, GOOD("Erin")].join("\n")));
  await expect(page.getByRole("heading", { name: "3 games found in club.pgn" })).toBeFocused();
  await expect(page.getByRole("checkbox", { name: /Carol/ })).toBeDisabled();
  await expect(page.getByText(/Ke4.* is not a legal move/)).toBeVisible();
  await page.getByRole("button", { name: "Import 2 games" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Alice/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Erin/ })).toBeVisible();
  expect(crashes).toEqual([]);
});

test("on a phone, takes a dropped file and keeps the import button clear of the tab bar", async ({ page }) => {
  await openImport(page);
  await page.setViewportSize({ width: 390, height: 844 });

  // Dropped on the heading, outside any field, while the page is set to pasting.
  // A string, because these specs are type-checked for Node, which has no DataTransfer.
  const content = Array.from({ length: 12 }, (_, i) => GOOD(`Player ${i}`)).join("\n");
  const transfer = await page.evaluateHandle(`(() => {
    const data = new DataTransfer();
    data.items.add(new File([${JSON.stringify(content)}], "club.pgn"));
    return data;
  })()`);
  await page.getByRole("heading", { level: 1 }).dispatchEvent("drop", { dataTransfer: transfer });
  await expect(page.getByRole("heading", { name: "12 games found in club.pgn" })).toBeVisible();

  const button = (await page.getByRole("button", { name: "Import 12 games" }).boundingBox())!;
  const tabs = (await page.getByRole("navigation", { name: "Main" }).filter({ visible: true }).boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(tabs.y);
});
