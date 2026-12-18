import type { Metric } from "@benchmark/core";

export interface DashboardOptions {
  heading: string;
  metrics: readonly Metric[];
  unit?: string;
}
