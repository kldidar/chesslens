import { loadEnv, type Plugin, type ResolvedConfig } from "vite";

/**
 * Keeps server secrets out of the browser bundle.
 *
 * Vite copies every `VITE_*` variable it can see into the JavaScript it ships, where anyone can read it. The
 * client needs no configuration today (the API is same-origin, see docs/frontend/FOUNDATION.md), so the
 * guard is strict:
 *
 * 1. Only the prefix `VITE_` may expose variables, and only names on the allow list may use it. A name that
 *    looks like a secret (key, token, password, …) is refused even if someone allow-lists it.
 * 2. After bundling, every emitted file is searched for the values of secret-looking variables from the
 *    environment and from the repository's `.env` (the backend's). A match fails the build. Messages name the
 *    variable and the file, never the value.
 *
 * Values shorter than MIN_SECRET_LENGTH are not searched for: they would match ordinary words, and real keys
 * are longer. The name check above is the main defence; the scan catches a secret pasted into source code.
 */

export const SECRET_NAME =
  /SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE|CREDENTIAL|API_?KEY|(^|_)KEY($|_)|DSN|DATABASE_URL|REDIS_URL/i;
export const MIN_SECRET_LENGTH = 16;
const ALLOWED_PREFIXES = ["VITE_"];

/** Problems with the variables Vite would expose to the browser; empty when all is well. */
export function checkClientEnv(exposed: Readonly<Record<string, string>>, allow: readonly string[]): string[] {
  const problems: string[] = [];
  for (const name of Object.keys(exposed).sort()) {
    if (SECRET_NAME.test(name)) {
      problems.push(`${name} looks like a secret and would be readable by anyone in the browser bundle.`);
    } else if (!allow.includes(name)) {
      problems.push(`${name} is not on the client environment allow list (tooling/client-env-guard.ts).`);
    }
  }
  return problems;
}

/** Secret-looking variables worth searching the bundle for: name → value (and URL passwords on their own). */
export function secretValues(env: Readonly<Record<string, string>>): Map<string, string> {
  const secrets = new Map<string, string>();
  for (const [name, value] of Object.entries(env)) {
    if (!SECRET_NAME.test(name)) continue;
    if (value.length >= MIN_SECRET_LENGTH) secrets.set(name, value);
    const password = urlPassword(value);
    if (password && password.length >= MIN_SECRET_LENGTH) secrets.set(`${name} (password)`, password);
  }
  return secrets;
}

function urlPassword(value: string): string | null {
  if (!value.includes("://")) return null;
  try {
    return decodeURIComponent(new URL(value).password) || null;
  } catch {
    return null;
  }
}

export interface Leak {
  name: string;
  file: string;
}

/** Which secrets appear in which emitted files. Only names and file names are returned. */
export function findLeaks(
  files: Iterable<readonly [file: string, text: string]>,
  secrets: Map<string, string>,
): Leak[] {
  const leaks: Leak[] = [];
  for (const [file, text] of files) {
    for (const [name, value] of secrets) {
      if (text.includes(value)) leaks.push({ name, file });
    }
  }
  return leaks;
}

export interface ClientEnvGuardOptions {
  /** `VITE_*` names the client may read. Empty: the app reads none. */
  allow?: readonly string[];
  /** Extra directories whose `.env` files hold secrets to search for (the backend's, at the repository root). */
  secretEnvDirs?: readonly string[];
}

export function clientEnvGuard({ allow = [], secretEnvDirs = [] }: ClientEnvGuardOptions = {}): Plugin {
  let config: ResolvedConfig;
  return {
    name: "chesslens:client-env-guard",
    apply: "build",
    configResolved(resolved) {
      config = resolved;
      const prefixes = Array.isArray(resolved.envPrefix) ? resolved.envPrefix : [resolved.envPrefix ?? "VITE_"];
      const extra = prefixes.filter((prefix) => !ALLOWED_PREFIXES.includes(prefix));
      if (extra.length) {
        throw new Error(`envPrefix may only be ${ALLOWED_PREFIXES.join(", ")}; found ${extra.join(", ")}.`);
      }
      const exposed = loadEnv(resolved.mode, resolved.envDir === false ? false : resolved.envDir, prefixes);
      const problems = checkClientEnv(exposed, allow);
      if (problems.length) throw new Error(`Client environment check failed:\n  ${problems.join("\n  ")}`);
    },
    generateBundle(_options, bundle) {
      const env: Record<string, string> = {};
      for (const dir of [...secretEnvDirs, config.envDir]) {
        if (dir !== false) Object.assign(env, loadEnv(config.mode, dir, ""));
      }
      const secrets = secretValues(env);
      if (secrets.size === 0) return;
      const decoder = new TextDecoder();
      const files = Object.values(bundle).map((item): readonly [string, string] => {
        if (item.type === "chunk") return [item.fileName, item.code];
        return [item.fileName, typeof item.source === "string" ? item.source : decoder.decode(item.source)];
      });
      const leaks = findLeaks(files, secrets);
      if (leaks.length) {
        this.error(
          `Secret values found in the browser bundle: ${leaks.map((l) => `${l.name} in ${l.file}`).join(", ")}.`,
        );
      }
    },
  };
}
