import { describe, expect, it } from "vitest";
import { evaluateSingleInstance } from "../../electron/main";

describe("single instance lock", () => {
  it("classifies primary when lock acquired", () => {
    expect(evaluateSingleInstance(true)).toBe("primary");
  });

  it("classifies secondary when lock refused", () => {
    expect(evaluateSingleInstance(false)).toBe("secondary");
  });
});
