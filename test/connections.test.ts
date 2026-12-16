import { expect, it } from "vitest";
import { verifiedSubject } from "../src/session-policy";
it("rejects a denied shopping grant and an account switch without polling", () => {
  expect(() => verifiedSubject(false, { sub: "a" }, "a")).toThrow();
  expect(() => verifiedSubject(true, { sub: "b" }, "a")).toThrow();
  expect(verifiedSubject(true, { sub: "a" }, "a")).toBe("a");
});
