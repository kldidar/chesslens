import { describe, expect, it } from "vitest";
import { ApiError } from "../lib/api";
import { en } from "./catalogue";
import { errorCodeKey, errorText, jobErrorText } from "./errors";
import { createTranslator } from "./translate";
// Read as text by Vite; only this test imports it, so it never reaches the bundle.
import contract from "../../../docs/api/API_CONTRACT.md?raw";
const catalogueSection = contract.slice(contract.indexOf("## 4. Error catalogue"), contract.indexOf("## 5."));
/** Every code in the first column of the two tables of API_CONTRACT.md §4 (HTTP errors and job errors). */
const contractCodes = new Set([...catalogueSection.matchAll(/^\| `(\w+)` \|/gm)].map((match) => match[1] as string));
/** Codes the client creates itself in lib/api.ts. */
const CLIENT_CODES = ["network_error", "csrf_unavailable"];

const { t } = createTranslator("en");
const ru = createTranslator("ru");

describe("error messages", () => {
  it("reads the error catalogue from the API contract", () => {
    expect(contractCodes.size).toBeGreaterThan(40);
    expect(contractCodes).toContain("rate_limited");
    expect(contractCodes).toContain("encoder_failed");
  });

  it.each([...contractCodes, ...CLIENT_CODES])("has a message for %s", (code) => {
    expect(errorCodeKey(code)).not.toBeNull();
  });

  it("has no message for a code that no longer exists", () => {
    const keys = Object.keys(en).filter((key) => key.startsWith("error.code."));
    const stale = keys.map((key) => key.slice("error.code.".length)).filter((code) => !contractCodes.has(code));
    expect(stale.sort()).toEqual([...CLIENT_CODES].sort());
  });

  it("shows the message for the code, never the server's English text", () => {
    const error = new ApiError(400, "invalid_credentials", "Server detail that must not be shown.");
    expect(errorText(error, t)).toBe("Email or password is incorrect.");
    expect(errorText(error, ru.t)).toBe("Неверный адрес почты или пароль.");
  });

  it("uses a screen's own message for a code when one is given", () => {
    const error = new ApiError(404, "not_found", "Not found.");
    expect(errorText(error, t, { not_found: "common.somethingWrong" })).toBe("Something went wrong");
    expect(errorText(new ApiError(400, "empty_pgn", "x"), t, { not_found: "common.somethingWrong" })).toBe(
      "The PGN is empty.",
    );
  });

  it("says how long to wait when the server tells", () => {
    const wait = (seconds: unknown) => new ApiError(429, "rate_limited", "x", { retry_after: seconds });
    expect(errorText(wait(30), t)).toBe("Too many attempts. Try again in 30 seconds.");
    expect(errorText(wait(3600), t)).toBe("Too many attempts. Try again in 60 minutes.");
    expect(errorText(wait(121), ru.t)).toBe("Слишком много попыток. Попробуйте снова через 3 минуты.");
    expect(errorText(wait("soon"), t)).toBe("Too many attempts. Wait a little and try again.");
  });

  it("falls back to a general message for unknown codes and other errors", () => {
    expect(errorText(new ApiError(418, "teapot", "x"), t)).toBe("Something went wrong. Please try again.");
    expect(errorText(new TypeError("boom"), t)).toBe("Something went wrong. Please try again.");
    expect(errorText("boom", ru.t)).toBe("Что-то пошло не так. Попробуйте ещё раз.");
  });

  it("explains failed jobs by their code", () => {
    expect(jobErrorText("engine_unavailable", t)).toBe("The chess engine was not available.");
    expect(jobErrorText("stale", ru.t)).toBe("Обработчик перестал отвечать, повторная попытка тоже не удалась.");
    expect(jobErrorText("unknown_code", t)).toBeNull();
    expect(jobErrorText(null, t)).toBeNull();
  });
});
