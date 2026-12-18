# Turborepo vs. Vite Task local-cache benchmark

This repository compares `turbo@2.11.5` and the Vite Task runner in `vite-plus@1.9.0` against the same pnpm workspace. The dependency chain is `packages/core` → `packages/ui` → `apps/web`; core and UI are Vite libraries and web is a Vite application. Every package exposes identical `lint`, `fmt`, `test`, and `build` scripts.

## Latest result

Measured on 2026-12-18 on arm64 macOS 27.0.1 with Node v24.20.0. On a local cache hit, Vite Task took about 1.7x as long as Turbo for every task:

| Workload | Turbo median (ms) | Vite Task median (ms) | Turbo/Vite |
| --- | ---: | ---: | ---: |
| lint | 61.5 | 107.9 | 0.570x |
| fmt | 60.4 | 104.6 | 0.578x |
| test | 60.0 | 104.1 | 0.577x |
| build | 61.0 | 105.3 | 0.579x |
| suite | 240.6 | 421.8 | 0.570x |

See [`results/benchmark.md`](./results/benchmark.md) for p95, min, mean, and stdev, and [`results/benchmark.json`](./results/benchmark.json) for the raw samples. Only local cache hits are measured; cold runs, remote caching, and CI are not.

## Reproduce

The Nix flake provides the reproducible benchmark toolchain for arm64 macOS: Node 24.20.0, pnpm 12.6.0, and hyperfine 1.20.0. `flake.lock` pins the exact nixpkgs revision, while pnpm's native arm64 macOS binary is fetched by a fixed hash and does not depend on Corepack downloading it at runtime.

With [direnv](https://direnv.net/) and its Nix integration installed, allow the environment once:

```sh
direnv allow
pnpm install --frozen-lockfile
pnpm benchmark
```

Without direnv, enter it explicitly:

```sh
nix develop
pnpm install --frozen-lockfile
pnpm benchmark
```

The benchmark calls only `./node_modules/.bin/turbo` and `./node_modules/.bin/vp`, so globally installed runners are never used. It disables Turbo telemetry and the Vite+ network upgrade check so runner timing does not include background network latency. Defaults are three warmups and 30 measured samples per runner/workload. The sample count can be shortened for a smoke run with `pnpm benchmark -- --warmups N --runs N`; `--runs` must be even. A smoke run also replaces files under `results/`, so do not commit its output as the canonical 3/30 result.

`scripts/benchmark.mjs` is the canonical benchmark because it prepares and verifies both caches, alternates runner order, checks every timed invocation for 3/3 hits, and validates restored build artifacts. `hyperfine` is included only for supplementary spot checks of individual commands; its output is not a replacement for the canonical result files. For example, after warming both build caches:

```sh
pnpm turbo:build
pnpm vite-task:build
hyperfine --warmup 3 --runs 30 'pnpm turbo:build' 'pnpm vite-task:build'
```

For individual manual checks, use the root scripts, which only delegate to a runner:

```sh
pnpm turbo:lint
pnpm turbo:fmt
pnpm turbo:test
pnpm turbo:build
pnpm vite-task:lint
pnpm vite-task:fmt
pnpm vite-task:test
pnpm vite-task:build
```

Vite Task package-script caching is disabled by default, so its root commands explicitly pass `--cache`. The independent lint, format, and test tasks use `--parallel`; build follows the `workspace:*` dependency graph in `core`, `ui`, `web` order. Turbo build uses `^build`; the non-build tasks depend on a zero-work transit node so their package tasks can remain parallel while dependency changes still flow through the task graph.

## Measurement and results

The script deletes only `.cache/turbo`, `node_modules/.vite/task-cache`, and the three package `dist` directories before cold preparation. It also removes the previous `benchmark.md` and `benchmark.json` at startup, so stale summary files cannot be mistaken for the in-progress run's logs. It then requires every timed invocation to report all three package tasks as cache hits. For build, it hashes cold artifacts, deletes every `dist`, restores them from each runner's cache, and requires the restored hash to match.

Wall-clock timing includes process startup and stdout/stderr production; output is captured in memory to avoid terminal rendering differences. Runner order alternates AB/BA. Results include median, nearest-rank p95, minimum, mean, population standard deviation, raw samples, and the Turbo-median/Vite-Task-median ratio. A ratio above 1 means Vite Task was faster by median. The `suite` workload invokes all four tasks sequentially.

- `results/benchmark.md`: readable summary
- `results/benchmark.json`: environment, protocol, raw samples, statistics, and ratios
- `results/cache-verification.json`: cold/warm verification and build artifact hashes
- `results/logs/`: cold and immediate cache-hit logs

All caches are local to this checkout. Remote caching, network transfer, CI, and cross-machine reuse are outside this benchmark.
