import { describe, expect, it } from "vitest";
import { isAllowed, packageRoot, renderNotices } from "./third-party-licenses";

describe("packageRoot", () => {
  it("finds plain and scoped packages, including nested node_modules", () => {
    expect(packageRoot("/app/node_modules/react/cjs/react.production.js")).toBe("/app/node_modules/react");
    expect(packageRoot("/app/node_modules/@tanstack/query-core/build/modern/index.js")).toBe(
      "/app/node_modules/@tanstack/query-core",
    );
    expect(packageRoot("/app/node_modules/a/node_modules/b/index.js")).toBe("/app/node_modules/a/node_modules/b");
    expect(packageRoot("C:\\app\\node_modules\\chess.js\\dist\\esm\\chess.js")).toBe("C:/app/node_modules/chess.js");
  });

  it("ignores first-party files, query strings and virtual modules", () => {
    expect(packageRoot("/app/src/main.tsx")).toBeNull();
    expect(packageRoot("/app/node_modules/motion/dist/index.mjs?v=123")).toBe("/app/node_modules/motion");
    expect(packageRoot("\0vite/preload-helper.js")).toBeNull();
  });
});

describe("isAllowed", () => {
  it("accepts permissive licences and OR-alternatives with one permissive option", () => {
    for (const ok of ["MIT", "ISC", "BSD-2-Clause", "0BSD", "OFL-1.1", "(MIT OR GPL-3.0-only)", "MIT AND ISC"]) {
      expect(isAllowed(ok), ok).toBe(true);
    }
  });

  it("rejects copyleft, unknown and mixed AND expressions", () => {
    for (const bad of [
      "GPL-3.0-or-later",
      "LGPL-3.0-only",
      "AGPL-3.0",
      "MPL-2.0",
      "UNKNOWN",
      "",
      "MIT AND GPL-3.0-only",
    ]) {
      expect(isAllowed(bad), bad).toBe(false);
    }
  });
});

describe("renderNotices", () => {
  it("is deterministic and lists every package with its licence text", () => {
    const pkgs = [
      {
        name: "react",
        version: "19.3.1",
        license: "MIT",
        url: "https://github.com/react/react",
        text: "MIT License …",
      },
    ];
    const extras = [{ title: "Pieces", text: "GPL-2.0-or-later" }];
    const once = renderNotices(pkgs, extras);
    expect(renderNotices(pkgs, extras)).toBe(once);
    expect(once).toContain("react@19.3.1 — MIT");
    expect(once).toContain("MIT License …");
    expect(once).toContain("Pieces");
  });
});
