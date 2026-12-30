// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { checkClientEnv, clientEnvGuard, findLeaks, secretValues } from "./client-env-guard";

const LONG_SECRET = "s3cr3t-value-that-must-never-ship";

describe("checkClientEnv", () => {
  it("accepts allow-listed public names", () => {
    expect(checkClientEnv({ VITE_PUBLIC_DOCS_URL: "https://example.org" }, ["VITE_PUBLIC_DOCS_URL"])).toEqual([]);
  });

  it("refuses names that are not allow-listed", () => {
    expect(checkClientEnv({ VITE_FEATURE: "1" }, [])).toEqual([
      "VITE_FEATURE is not on the client environment allow list (tooling/client-env-guard.ts).",
    ]);
  });

  it("refuses secret-looking names even when allow-listed", () => {
    for (const name of ["VITE_API_KEY", "VITE_STRIPE_SECRET", "VITE_AUTH_TOKEN", "VITE_DB_PASSWORD", "VITE_KEY"]) {
      const problems = checkClientEnv({ [name]: "x" }, [name]);
      expect(problems, name).toHaveLength(1);
      expect(problems[0]).toContain("looks like a secret");
    }
  });
});

describe("secretValues", () => {
  it("collects long values of secret-looking variables and URL passwords", () => {
    const secrets = secretValues({
      DJANGO_SECRET_KEY: LONG_SECRET,
      DATABASE_URL: "postgres://chesslens:a-long-database-password@db:5432/chesslens",
      AI_PROVIDER: "anthropic-and-a-long-value",
      SHORT_TOKEN: "abc",
    });
    expect([...secrets.keys()].sort()).toEqual(["DATABASE_URL", "DATABASE_URL (password)", "DJANGO_SECRET_KEY"]);
    expect(secrets.get("DATABASE_URL (password)")).toBe("a-long-database-password");
  });
});

describe("findLeaks", () => {
  it("names the variable and the file, never the value", () => {
    const leaks = findLeaks(
      [
        ["assets/index.js", `const k = "${LONG_SECRET}";`],
        ["assets/clean.js", "const k = 1;"],
      ],
      new Map([["DJANGO_SECRET_KEY", LONG_SECRET]]),
    );
    expect(leaks).toEqual([{ name: "DJANGO_SECRET_KEY", file: "assets/index.js" }]);
    expect(JSON.stringify(leaks)).not.toContain(LONG_SECRET);
  });
});

describe("clientEnvGuard in a real build", () => {
  let dir = "";
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    delete process.env.CHESSLENS_TEST_SECRET_TOKEN;
  });

  function project(files: Record<string, string>): string {
    dir = mkdtempSync(join(tmpdir(), "chesslens-env-guard-"));
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return dir;
  }

  function bundle(root: string) {
    return build({
      root,
      configFile: false,
      logLevel: "silent",
      plugins: [clientEnvGuard()],
      build: { write: false, rollupOptions: { input: join(root, "main.js") } },
    });
  }

  it("builds a bundle that exposes nothing", async () => {
    const root = project({ "main.js": "console.log(import.meta.env.MODE);\n" });
    await expect(bundle(root)).resolves.toBeDefined();
  });

  it("fails when a .env file would expose a secret to the browser", async () => {
    const root = project({ "main.js": "console.log(1);\n", ".env": "VITE_API_TOKEN=abc\n" });
    await expect(bundle(root)).rejects.toThrow(/VITE_API_TOKEN looks like a secret/);
  });

  it("fails when a secret value from the environment ends up in the code, without printing it", async () => {
    process.env.CHESSLENS_TEST_SECRET_TOKEN = LONG_SECRET;
    const root = project({ "main.js": `console.log("${LONG_SECRET}");\n` });
    const error = await bundle(root).then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(String(error)).toMatch(/CHESSLENS_TEST_SECRET_TOKEN in .*\.js/);
    expect(String(error)).not.toContain(LONG_SECRET);
  });
});
