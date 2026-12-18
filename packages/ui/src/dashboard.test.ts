import { describe, expect, it } from "vitest";

import { renderDashboard } from "./dashboard";

describe("renderDashboard", () => {
  it("renders normalized summary content", () => {
    const html = renderDashboard({
      heading: "  cache benchmark ",
      metrics: [
        { label: "median", value: 42 },
        { label: "p95", value: 57 },
      ],
    });

    expect(html).toContain("Cache Benchmark");
    expect(html).toContain("2 samples, mean 49.50ms");
  });
});
