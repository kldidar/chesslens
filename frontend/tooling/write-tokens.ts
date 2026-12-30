/**
 * `npm run tokens`: regenerates the CSS, TypeScript, renderer palette and icons from
 * docs/design/tokens.json. Run it after changing the tokens or the mark, and commit the results.
 */
import { writeFileSync } from "node:fs";
import { stdout } from "node:process";
import { relative } from "node:path";
import { generatedFiles, REPO } from "./generated.ts";

for (const [path, content] of await generatedFiles()) {
  writeFileSync(path, content);
  stdout.write(`wrote ${relative(REPO, path)}\n`);
}
