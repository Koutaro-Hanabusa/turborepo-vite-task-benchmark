import { describe, expect, it } from "vitest";

import { clamp, mean, percentile, sum } from "./numbers";

describe("number helpers", () => {
  it("summarizes a numeric series", () => {
    expect(sum([2, 4, 6])).toBe(12);
    expect(mean([2, 4, 6])).toBe(4);
  });

  it("clamps and selects a nearest-rank percentile", () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(percentile([1, 4, 2, 3], 0.75)).toBe(3);
  });
});
