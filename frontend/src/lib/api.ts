/**
 * Thin fetch wrapper for the same-origin Django API.
 *
 * Auth is a Django session cookie; unsafe requests echo the `csrftoken` cookie in X-CSRFToken
 * (Django's documented SPA pattern). Errors are normalised from the backend envelope
 * `{"error": {"code", "message", "details"}}` into `ApiError`.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field errors from a 400 validation response, flattened to `{field: "first message"}`. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    if (this.details && typeof this.details === "object" && !Array.isArray(this.details)) {
      for (const [key, value] of Object.entries(this.details as Record<string, unknown>)) {
        if (Array.isArray(value) && typeof value[0] === "string") out[key] = value[0];
        else if (typeof value === "string") out[key] = value;
      }
    }
    return out;
  }
}

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function readCookie(name: string): string | null {
  for (const part of document.cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

let csrfRequest: Promise<void> | null = null;

async function ensureCsrf(): Promise<string> {
  let token = readCookie("csrftoken");
  if (token) return token;
  csrfRequest ??= fetch("/api/auth/csrf/", { credentials: "same-origin" }).then(() => undefined);
  try {
    await csrfRequest;
  } finally {
    csrfRequest = null;
  }
  token = readCookie("csrftoken");
  if (!token) throw new ApiError(0, "csrf_unavailable", "Could not establish a secure session. Please reload the page.");
  return token;
}

async function parseError(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    /* non-JSON error page (proxy, gateway) */
  }
  const envelope = (body as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
  if (envelope?.message) {
    return new ApiError(response.status, envelope.code ?? "error", envelope.message, envelope.details);
  }
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return new ApiError(response.status, "service_unavailable", "The ChessLens server is not reachable right now.");
  }
  return new ApiError(response.status, "error", `Request failed (${response.status}).`);
}

export async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  if (UNSAFE.has(method)) headers["X-CSRFToken"] = await ensureCsrf();

  let response: Response;
  try {
    response = await fetch(path, { method, headers, body: payload ?? null, credentials: "same-origin", signal: signal ?? null });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "network_error", "Network error — check your connection and try again.");
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: (path: string) => request<void>("DELETE", path),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return "Something went wrong. Please try again.";
  return "Something went wrong.";
}
