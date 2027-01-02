import { fileURLToPath } from "node:url";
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

const PASSWORD = "a-long-e2e-password-42";

async function createAccount(page: Page): Promise<string> {
  const email = `e2e-import-${Date.now()}@example.com`;
  await page.goto("/");
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();
  return email;
}

async function openImport(page: Page) {
  await createAccount(page);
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

test("signs in, uploads a file, imports the chosen games and opens them as they were played", async ({ page }) => {
  // The file the backend's import tests read: five games with a special move, three with a move that is not legal.
  const file = fileURLToPath(new URL("../../backend/tests/fixtures/pgn/special_moves.pgn", import.meta.url));
  const email = await createAccount(page);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: /See beyond/ })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();

  await page.goto("/import");
  await page.getByRole("radio", { name: "Upload file" }).click();
  await page.getByLabel("PGN file").setInputFiles(file);
  await expect(page.getByRole("heading", { name: "8 games found in special_moves.pgn" })).toBeVisible();
  for (const white of ["Blocked", "Late", "Unnamed"]) {
    await expect(page.getByRole("checkbox", { name: new RegExp(white) })).toBeDisabled();
  }
  await page.getByRole("checkbox", { name: /Loyd/ }).uncheck();
  await page.getByRole("checkbox", { name: /Fool/ }).uncheck();
  await page.getByRole("button", { name: "Import 3 games" }).click();

  const rows = page.getByRole("table", { name: "Games" }).getByRole("row");
  await expect(rows).toHaveCount(4); // the heading and the three chosen games

  // Each game's last position, as pieces on the board: the squares the special move filled and emptied.
  const games = [
    {
      white: "Castler",
      last: "O-O-O",
      filled: { g1: "wK", f1: "wR", c8: "bK", d8: "bR" },
      emptied: ["e1", "h1", "e8", "a8"],
    },
    { white: "Passer", last: "exd3", filled: { d3: "bP" }, emptied: ["d4", "e4"] },
    { white: "Promoter", last: "hxg8=Q", filled: { g8: "wQ" }, emptied: ["h7"] },
  ];
  for (const game of games) {
    await page.getByRole("link", { name: new RegExp(game.white) }).click();
    await expect(page.getByRole("heading", { name: new RegExp(game.white) })).toBeVisible();
    await expect(page.getByRole("button", { name: game.last, exact: true })).toBeVisible();
    await page.keyboard.press("End");
    for (const [square, piece] of Object.entries(game.filled)) {
      await expect(page.locator(`#workspace-square-${square} [data-piece="${piece}"]`)).toBeVisible();
    }
    for (const square of game.emptied) {
      await expect(page.locator(`#workspace-square-${square} [data-piece]`)).toHaveCount(0);
    }
    await page.goBack();
    await expect(rows).toHaveCount(4);
  }

  // The same file again: the saved games are recognised, and only the two left out are added.
  await page.goto("/import");
  await page.getByRole("radio", { name: "Upload file" }).click();
  await page.getByLabel("PGN file").setInputFiles(file);
  await expect(page.getByText("In your library", { exact: true })).toHaveCount(3);
  await page.getByRole("button", { name: "Import 2 games" }).click();
  await expect(rows).toHaveCount(6);
});

test("refuses moves written with other piece letters instead of reading them as pawn moves", async ({ page }) => {
  await openImport(page);
  await page.getByLabel("PGN text").fill('[White "Ivan"]\n[Black "Pyotr"]\n[Result "*"]\n\n1. e4 e5 2. Кf3 Кc6 *\n');
  await page.getByRole("button", { name: "Preview games" }).click();
  await expect(page.getByRole("checkbox", { name: /Ivan/ })).toBeDisabled();
  await expect(page.getByText(/Кf3.* is not valid notation\. PGN names the pieces K, Q, R, B and N\./)).toBeVisible();
});
