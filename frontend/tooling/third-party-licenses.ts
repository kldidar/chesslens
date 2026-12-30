import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { Plugin } from "vite";

/**
 * Licence notices for the browser bundle.
 *
 * Minified JavaScript drops the copyright comments that MIT/ISC/BSD licences require to travel with
 * copies of the code. At build time this plugin collects every npm package whose code ends up in the
 * bundle and writes their licence texts to `third-party-licenses.txt` next to the bundle.
 *
 * It also enforces the frontend licence policy (docs/adr/0008-licensing-and-distribution.md): the code
 * shipped to browsers may only contain permissively licensed packages. A copyleft package in the
 * bundle (GPL, LGPL, AGPL, MPL, …) fails the build.
 */

export const ALLOWED_LICENSES = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "Apache-2.0",
  "OFL-1.1",
]);

const LICENSE_FILE = /^(licen[cs]e|copying)([.-].*)?$/i;

export interface PackageNotice {
  name: string;
  version: string;
  license: string;
  url: string;
  text: string;
}

export interface ExtraNotice {
  title: string;
  file: string;
}

/** Root directory of the npm package that contains `id`, or null for first-party and virtual modules. */
export function packageRoot(id: string): string | null {
  const path = id.split("?")[0]!.replaceAll("\\", "/");
  if (path.startsWith("\0")) return null;
  const marker = "/node_modules/";
  const at = path.lastIndexOf(marker);
  if (at < 0) return null;
  const parts = path.slice(at + marker.length).split("/");
  const depth = parts[0]?.startsWith("@") ? 2 : 1;
  if (parts.length < depth) return null;
  return path.slice(0, at + marker.length) + parts.slice(0, depth).join("/");
}

/** True if an SPDX expression is allowed: every AND term must be allowed, and one OR alternative suffices. */
export function isAllowed(expression: string): boolean {
  const cleaned = expression.replace(/[()]/g, " ").trim();
  if (!cleaned) return false;
  return cleaned
    .split(/\s+OR\s+/)
    .some((alternative) => alternative.split(/\s+AND\s+/).every((term) => ALLOWED_LICENSES.has(term.trim())));
}

interface PackageJson {
  name: string;
  version: string;
  license?: string | { type?: string };
  repository?: string | { url?: string };
  homepage?: string;
  dependencies?: Record<string, string>;
}

function readPackageJson(root: string): PackageJson {
  return JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as PackageJson;
}

/** Node-style lookup of `name` from inside the package at `fromRoot`; null when not installed (optional deps). */
function resolveDependency(fromRoot: string, name: string): string | null {
  let dir = fromRoot;
  for (;;) {
    if (basename(dir) !== "node_modules") {
      const candidate = join(dir, "node_modules", name);
      if (existsSync(join(candidate, "package.json"))) return candidate.replaceAll("\\", "/");
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Bundled packages plus their runtime dependency closure. Some packages inline their dependencies into
 * their own dist files (react-chessboard ships @dnd-kit that way), which a module graph cannot see.
 */
function withDependencies(roots: Iterable<string>): Set<string> {
  const all = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const root = queue.pop()!;
    if (all.has(root)) continue;
    all.add(root);
    for (const dep of Object.keys(readPackageJson(root).dependencies ?? {})) {
      const resolved = resolveDependency(root, dep);
      if (resolved && !all.has(resolved)) queue.push(resolved);
    }
  }
  return all;
}

function readNotice(root: string): PackageNotice {
  const pkg = readPackageJson(root);
  const license = typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? "UNKNOWN");
  const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  const file = readdirSync(root).find((entry) => LICENSE_FILE.test(entry));
  const text = file
    ? readFileSync(join(root, file), "utf8").trim()
    : `(The package ships no license file; package.json declares "${license}".)`;
  return {
    name: pkg.name,
    version: pkg.version,
    license,
    url: (repo ?? pkg.homepage ?? "").replace(/^git\+/, ""),
    text,
  };
}

export function renderNotices(packages: PackageNotice[], extras: { title: string; text: string }[]): string {
  const rule = "=".repeat(80);
  const thin = "-".repeat(80);
  const header = [
    "ChessLens — third-party software in this web application",
    "",
    "ChessLens's own code is MIT-licensed (LICENSE in the source repository).",
    "This file lists the open-source packages included in the JavaScript and CSS served to your browser,",
    "with their license texts. It is generated at build time from the bundle itself.",
  ];
  const sections = packages.map((p) => [rule, `${p.name}@${p.version} — ${p.license}`, p.url, thin, p.text].join("\n"));
  const extraSections = extras.map((e) => [rule, e.title, thin, e.text].join("\n"));
  return [header.join("\n"), ...sections, ...extraSections, ""].join("\n\n");
}

/**
 * @param include packages that are bundled outside the JavaScript module graph (CSS-imported fonts,
 *                bundler runtime helpers), named relative to `node_modules`.
 * @param extras  further notices to append (e.g. licence files of assets in `public/`).
 */
export function thirdPartyLicenses(options: { include?: string[]; extras?: ExtraNotice[] } = {}): Plugin {
  let projectRoot = process.cwd();
  return {
    name: "chesslens:third-party-licenses",
    apply: "build",
    configResolved(config) {
      projectRoot = config.root;
    },
    generateBundle(_output, bundle) {
      const graphRoots = new Set<string>();
      for (const item of Object.values(bundle)) {
        if (item.type !== "chunk") continue;
        for (const id of item.moduleIds) {
          const root = packageRoot(id);
          if (root) graphRoots.add(root);
        }
      }
      // Packages from the module graph bring their runtime dependencies; explicit includes (fonts, the
      // bundler's injected helpers) are listed as they are, because their own dependencies never ship.
      const roots = withDependencies(graphRoots);
      for (const name of options.include ?? []) {
        const root = resolve(projectRoot, "node_modules", name);
        if (!existsSync(join(root, "package.json"))) this.error(`third-party-licenses: package "${name}" not found`);
        roots.add(root.replaceAll("\\", "/"));
      }

      const byId = new Map<string, PackageNotice>();
      for (const root of roots) {
        const notice = readNotice(root);
        byId.set(`${notice.name}@${notice.version}`, notice);
      }
      const packages = [...byId.values()].sort(
        (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
      );

      const rejected = packages.filter((p) => !isAllowed(p.license));
      if (rejected.length > 0) {
        this.error(
          "Packages with licenses outside the frontend allow-list would be shipped to browsers: " +
            rejected.map((p) => `${p.name}@${p.version} (${p.license})`).join(", ") +
            ". See docs/adr/0008-licensing-and-distribution.md.",
        );
      }

      const extras = (options.extras ?? []).map((e) => ({
        title: e.title,
        text: readFileSync(resolve(projectRoot, e.file), "utf8").trim(),
      }));
      this.emitFile({ type: "asset", fileName: "third-party-licenses.txt", source: renderNotices(packages, extras) });
    },
  };
}
