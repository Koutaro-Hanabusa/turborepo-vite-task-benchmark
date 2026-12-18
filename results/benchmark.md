# Local cache-hit benchmark results

- Environment: Node v24.20.0, arm64 macOS 27.0.1 (27.0.0)
- Runners: turbo 2.11.5, vite-plus 1.9.0
- Protocol: 3 warmups + 30 measured samples per runner/workload, alternating AB/BA order
- Timing: wall-clock, child stdout/stderr captured in memory; each measured command was required to report 3/3 local cache hits
- p95: nearest-rank; stdev: population standard deviation

| Workload | Runner | Median (ms) | p95 (ms) | Min (ms) | Mean (ms) | Stdev (ms) | Turbo/Vite median |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| lint | turbo | 61.549 | 70.435 | 59.301 | 62.662 | 3.294 | — |
| lint | viteTask | 107.891 | 112.602 | 105.188 | 108.314 | 2.107 | 0.570x |
| fmt | turbo | 60.444 | 65.445 | 58.470 | 61.097 | 2.070 | — |
| fmt | viteTask | 104.622 | 112.897 | 102.533 | 106.739 | 7.583 | 0.578x |
| test | turbo | 60.019 | 61.711 | 58.842 | 60.187 | 0.803 | — |
| test | viteTask | 104.063 | 110.663 | 101.730 | 105.120 | 3.830 | 0.577x |
| build | turbo | 60.990 | 68.898 | 58.620 | 61.689 | 3.108 | — |
| build | viteTask | 105.262 | 110.679 | 102.315 | 105.864 | 2.499 | 0.579x |
| suite | turbo | 240.560 | 257.322 | 237.443 | 242.466 | 6.454 | — |
| suite | viteTask | 421.758 | 433.158 | 415.199 | 422.615 | 4.761 | 0.570x |

The ratio is shown on the Vite Task row. A value above 1 means Vite Task had the lower median; below 1 means Turbo had the lower median. `suite` invokes lint, fmt, test, then build sequentially and includes all four CLI startups and captured output.
