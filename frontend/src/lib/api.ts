import { isLocale } from "../i18n/locales";
import type { Paginated } from "./types";

/**
 * Thin fetch wrapper for the same-origin Django API.
 *
 * Auth is a Django session cookie; unsafe requests echo the `csrftoken` cookie in X-CSRFToken
 * (Django's documented SPA pattern). If the server answers `csrf_failed`, the request is sent once more
 * with a freshly fetched token (ADR-0013). Errors are normalised from the backend envelope
 * `{"error": {"code", "message", "details"}}` into `ApiError`. Every request names the language the page
 * is shown in, so field messages in `details` come back in it (ADR-0017).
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

/** The CSRF token from its cookie, fetched first if missing or if `refresh` says the server refused it. */
async function ensureCsrf(refresh = false): Promise<string> {
  let token = refresh ? null : readCookie("csrftoken");
  if (token) return token;
  csrfRequest ??= fetch("/api/auth/csrf/", { credentials: "same-origin" }).then(() => undefined);
  try {
    await csrfRequest;
  } finally {
    csrfRequest = null;
  }
  token = readCookie("csrftoken");
  if (!token)
    throw new ApiError(0, "csrf_unavailable", "Could not establish a secure session. Please reload the page.");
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

/** The language of the page as shown: `<html lang>`, which the I18nProvider keeps in step with the interface. */
function pageLanguage(): string | null {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : null;
}

export async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const language = pageLanguage();
  if (language) headers["Accept-Language"] = language;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const send = async (refreshCsrf: boolean): Promise<Response> => {
    if (UNSAFE.has(method)) headers["X-CSRFToken"] = await ensureCsrf(refreshCsrf);
    try {
      return await fetch(path, {
        method,
        headers,
        body: payload ?? null,
        credentials: "same-origin",
        signal: signal ?? null,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      throw new ApiError(0, "network_error", "Network error — check your connection and try again.");
    }
  };

  let response = await send(false);
  if (!response.ok) {
    const error = await parseError(response);
    // The token was rotated or cleared since it was read (for example by a sign-in in another tab).
    // One retry with a fresh token; a second refusal is a real error.
    if (error.code !== "csrf_failed" || !UNSAFE.has(method)) throw error;
    response = await send(true);
    if (!response.ok) throw await parseError(response);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** A broken `next` link can never make `getAll` loop: it stops after this many pages. */
const MAX_PAGES = 50;

/**
 * Every list endpoint is paginated as `{count, next, previous, results}` (ADR-0012). `getAll` asks for
 * the largest page (100) and follows `next` until the list is complete, for views that show a whole list.
 * DRF's `next` is an absolute URL built from the request's host, which behind a dev proxy can name
 * another origin, so only its path and query are followed.
 */
async function getAll<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  let next: string | null = `${path}${path.includes("?") ? "&" : "?"}page_size=100`;
  const items: T[] = [];
  for (let page = 0; next !== null && page < MAX_PAGES; page += 1) {
    const body: Paginated<T> = await request<Paginated<T>>("GET", next, undefined, signal);
    items.push(...body.results);
    if (body.next === null) break;
    const url: URL = new URL(body.next, window.location.href);
    next = `${url.pathname}${url.search}`;
  }
  return items;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal),
  getAll,
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: (path: string) => request<void>("DELETE", path),
};
