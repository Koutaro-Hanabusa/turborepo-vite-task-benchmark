import type { Metric } from "@benchmark/core";

import { escapeHtml } from "./escape";

export function renderMetricTable(metrics: readonly Metric[]): string {
  const rows = metrics
    .map(
      ({ label, value }) =>
        `<tr><th scope="row">${escapeHtml(label)}</th><td>${value.toFixed(2)}</td></tr>`,
    )
    .join("");
  return `<table><tbody>${rows}</tbody></table>`;
}
