export interface Metric {
  label: string;
  value: number;
}

export interface MetricSummary {
  count: number;
  maximum: number;
  mean: number;
  minimum: number;
}
