import { describe, expect, it } from "vitest";

import { exampleMetrics } from "./data";

describe("exampleMetrics", () => {
  it("keeps values sorted for display", () => {
    expect(exampleMetrics.map(({ value }) => value)).toEqual([38.2, 44.8, 61.3]);
  });
});
