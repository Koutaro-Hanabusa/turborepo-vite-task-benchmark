import { describe, expect, it } from "vitest";

import { chunk } from "./collections";

describe("chunk", () => {
  it("partitions values without dropping a remainder", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("rejects invalid sizes", () => {
    expect(() => chunk([1], 0)).toThrow(RangeError);
  });
});
