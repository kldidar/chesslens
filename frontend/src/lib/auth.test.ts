import { describe, expect, it } from "vitest";
import { readResetLink } from "./auth";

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
