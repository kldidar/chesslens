/**
 * Every file generated from docs/design/tokens.json, with its content. `npm run tokens` writes them;
 * tooling/tokens.test.ts compares them with the committed copies.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";
import { iconFiles } from "./icons.ts";
import { rendererPalette, tokensCss, tokensTs, type Tokens } from "./tokens.ts";

export const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = resolve(FRONTEND, "..");
export const TOKENS_FILE = join(REPO, "docs/design/tokens.json");

export function readTokens(): Tokens {
  return JSON.parse(readFileSync(TOKENS_FILE, "utf8")) as Tokens;
}

/** Formats source the way `npm run format` would, so the generated files pass `format:check`. */
async function pretty(path: string, source: string): Promise<string> {
  const config = (await resolveConfig(path)) ?? {};
  return format(source, { ...config, filepath: path });
}

/** Absolute path → content of every generated file. */
export async function generatedFiles(tokens: Tokens = readTokens()): Promise<Map<string, Buffer | string>> {
  const css = join(FRONTEND, "src/styles/tokens.css");
  const ts = join(FRONTEND, "src/styles/tokens.gen.ts");
  const files = new Map<string, Buffer | string>([
    [css, await pretty(css, tokensCss(tokens))],
    [ts, await pretty(ts, tokensTs(tokens))],
    [join(REPO, "backend/apps/video_rendering/palette.json"), rendererPalette(tokens)],
  ]);
  for (const [name, content] of Object.entries(iconFiles(tokens))) files.set(join(FRONTEND, "public", name), content);
  return files;
}
