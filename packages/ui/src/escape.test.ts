import { describe, expect, it } from "vitest";

import { escapeHtml } from "./escape";

describe("escapeHtml", () => {
  it("escapes markup-sensitive characters", () => {
    expect(escapeHtml('<button title="x">&</button>')).toBe(
      "&lt;button title=&quot;x&quot;&gt;&amp;&lt;/button&gt;",
    );
  });
});
