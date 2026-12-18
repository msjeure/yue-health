import { describe, expect, it } from "vitest";
import { zonedLocalToUtc } from "./time";

describe("zonedLocalToUtc", () => {
  it("converts New York wall time in winter and summer", () => {
    expect(zonedLocalToUtc("2027-01-15T10:00").toISOString()).toBe("2027-01-15T15:00:00.000Z");
    expect(zonedLocalToUtc("2027-07-15T10:00").toISOString()).toBe("2027-07-15T14:00:00.000Z");
  });
  it("handles the spring-forward day", () => {
    expect(zonedLocalToUtc("2027-03-14T12:00").toISOString()).toBe("2027-03-14T16:00:00.000Z");
  });
  it("rejects malformed input", () => {
    expect(() => zonedLocalToUtc("tomorrow")).toThrow();
  });
});
