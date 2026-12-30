import { describe, expect, it } from "vitest";
import { emailLanguage, readResetLink } from "./auth";

describe("readResetLink", () => {
  it("reads uid and token from the fragment of the emailed link", () => {
    expect(readResetLink("#uid=MQ&token=cmt3sz-0123abcd")).toEqual({ uid: "MQ", token: "cmt3sz-0123abcd" });
  });

  it("refuses a link with a part missing", () => {
    expect(readResetLink("")).toBeNull();
    expect(readResetLink("#uid=MQ")).toBeNull();
    expect(readResetLink("#token=abc")).toBeNull();
  });
});

describe("emailLanguage", () => {
  it("writes in Russian for a Russian browser and in English otherwise", () => {
    expect(emailLanguage(["ru-RU", "en"])).toBe("ru");
    expect(emailLanguage(["en-GB", "ru"])).toBe("en");
    expect(emailLanguage(["kk"])).toBe("en");
    expect(emailLanguage([])).toBe("en");
  });
});
