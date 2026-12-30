/**
 * The server's readiness (`GET /api/health/ready/`, API_CONTRACT §3.1), read by the app shell so a missing
 * engine or a stopped queue is explained before an action fails.
 *
 * The endpoint answers 200 when the database and Redis are up (`status` "ok" or "degraded") and 503 when
 * one of them is not ("down"); both carry the same body. Anything else, or no answer, means the server
 * cannot be reached.
 */

export type ComponentState = "ok" | "unavailable";

export interface Readiness {
  status: "ok" | "degraded" | "down";
  components: { database: ComponentState; redis: ComponentState; engine: ComponentState; ffmpeg: ComponentState };
  ai_provider: string;
}

/** What the banner reports, most serious first. */
export type ServiceProblem = "unreachable" | "database" | "redis" | "engine" | "ffmpeg";

const COMPONENTS = ["database", "redis", "engine", "ffmpeg"] as const;

function isReadiness(body: unknown): body is Readiness {
  if (!body || typeof body !== "object") return false;
  const { status, components } = body as { status?: unknown; components?: unknown };
  if (status !== "ok" && status !== "degraded" && status !== "down") return false;
  if (!components || typeof components !== "object") return false;
  return COMPONENTS.every((name) => {
    const state = (components as Record<string, unknown>)[name];
    return state === "ok" || state === "unavailable";
  });
}

/** The readiness report, or null when the server cannot be reached or answers something else. */
export async function fetchReadiness(signal?: AbortSignal): Promise<Readiness | null> {
  let response: Response;
  try {
    response = await fetch("/api/health/ready/", { headers: { Accept: "application/json" }, signal: signal ?? null });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return null;
  }
  if (response.status !== 200 && response.status !== 503) return null;
  try {
    const body: unknown = await response.json();
    return isReadiness(body) ? body : null;
  } catch {
    return null; // a proxy's HTML error page
  }
}

export function serviceProblems(readiness: Readiness | null): ServiceProblem[] {
  if (readiness === null) return ["unreachable"];
  return COMPONENTS.filter((name) => readiness.components[name] === "unavailable");
}
