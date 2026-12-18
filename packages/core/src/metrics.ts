import { mean } from "./numbers";
import type { Metric, MetricSummary } from "./types";

export function summarizeMetrics(metrics: readonly Metric[]): MetricSummary {
  const values = metrics.map(({ value }) => value);
  return {
    count: values.length,
    maximum: values.length === 0 ? 0 : Math.max(...values),
    mean: mean(values),
    minimum: values.length === 0 ? 0 : Math.min(...values),
  };
}
