import { summarizeMetrics, titleCase } from "@benchmark/core";

import { escapeHtml } from "./escape";
import { renderMetricCard } from "./metric-card";
import type { DashboardOptions } from "./types";

export function renderDashboard({ heading, metrics, unit = "ms" }: DashboardOptions): string {
  const summary = summarizeMetrics(metrics);
  const cards = metrics.map(({ label, value }) => renderMetricCard(label, value, unit)).join("\n");

  return `<main>
  <h1>${escapeHtml(titleCase(heading))}</h1>
  <p>${summary.count} samples, mean ${summary.mean.toFixed(2)}${escapeHtml(unit)}</p>
  <section class="metric-grid">${cards}</section>
</main>`;
}
