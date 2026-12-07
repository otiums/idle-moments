import { describe, expect, it } from "vitest";
import { err, ok, type Result } from "./result.js";

function parsePositive(input: number): Result<number, string> {
  return input > 0 ? ok(input) : err("not positive");
}

describe("Result", () => {
  it("carries the value of a success", () => {
    const result = parsePositive(3);

    expect(result).toEqual({ ok: true, value: 3 });
  });

  it("carries the error of an expected failure", () => {
    const result = parsePositive(-1);

    expect(result).toEqual({ ok: false, error: "not positive" });
  });
});
