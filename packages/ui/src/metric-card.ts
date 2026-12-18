import { normalizeLabel } from "@benchmark/core";

import { escapeHtml } from "./escape";

export function renderMetricCard(label: string, value: number, unit = ""): string {
  const normalizedLabel = normalizeLabel(label);
  return `<article class="metric-card" data-label="${escapeHtml(normalizedLabel)}">
  <strong>${escapeHtml(label)}</strong>
  <span>${value.toFixed(2)}${escapeHtml(unit)}</span>
</article>`;
}
