# Turborepo vs. Vite Task local-cache benchmark

This repository compares `turbo@2.11.5` and the Vite Task runner in `vite-plus@1.9.0` against the same pnpm workspace. The dependency chain is `packages/core` → `packages/ui` → `apps/web`; core and UI are Vite libraries and web is a Vite application. Every package exposes identical `lint`, `fmt`, `test`, and `build` scripts.

## Latest result

Measured on 2026-12-18 on Apple M4, macOS 27.0.1, Node v24.20.0, with hyperfine 2.0.0 (2 warmups, 10 runs) by [`scripts/hyperfine.sh`](./scripts/hyperfine.sh). Time is the median with min–max; memory is the median of the peak RSS. On a local cache hit, Vite Task took 1.5–1.6x as long as Turbo for every task:

| Task | Runner | Time | Min–max | Memory |
| --- | --- | ---: | ---: | ---: |
| lint | Turbo | 61 ms | 59–72 ms | 42 MiB |
| | Vite Task | 100 ms | 92–113 ms | 68 MiB |
| fmt | Turbo | 63 ms | 60–69 ms | 42 MiB |
| | Vite Task | 94 ms | 93–110 ms | 68 MiB |
| test | Turbo | 65 ms | 61–74 ms | 42 MiB |
| | Vite Task | 100 ms | 95–111 ms | 69 MiB |
| build | Turbo | 64 ms | 60–100 ms | 42 MiB |
| | Vite Task | 97 ms | 94–108 ms | 68 MiB |

The raw measurements are in [`results/hyperfine/`](./results/hyperfine). Both runners are started from `node_modules/.bin`, so both include Node startup; Vite Task runs on Node and has no standalone binary. The script checks afterwards that every task is a full 3/3 cache hit.

The longer protocol in `scripts/benchmark.mjs` (3 warmups, 30 runs, alternating order) gives the same picture for cache hits; see [`results/benchmark.md`](./results/benchmark.md).

### Cache miss

[`scripts/hyperfine-miss.sh`](./scripts/hyperfine-miss.sh) measures runs that execute every task and write the cache. Turbo gets `--cache=local:w`, which skips reading the cache but still writes it. Vite Task has no such flag, so `vp cache clean` clears its task cache before each run in hyperfine's `--prepare` step, which is not timed. Here Vite Task was faster for every task, and Turbo took 1.1–1.5x as long:

| Task | Runner | Time | Min–max | Memory |
| --- | --- | ---: | ---: | ---: |
| lint | Turbo | 295 ms | 292–320 ms | 112 MiB |
| | Vite Task | 242 ms | 235–252 ms | 112 MiB |
| fmt | Turbo | 293 ms | 291–311 ms | 111 MiB |
| | Vite Task | 241 ms | 236–301 ms | 112 MiB |
| test | Turbo | 457 ms | 451–505 ms | 111 MiB |
| | Vite Task | 409 ms | 397–423 ms | 113 MiB |
| build | Turbo | 678 ms | 674–710 ms | 110 MiB |
| | Vite Task | 460 ms | 453–494 ms | 112 MiB |

The raw measurements are in [`results/hyperfine-miss/`](./results/hyperfine-miss). The script checks afterwards that every run executed all three package tasks. Remote caching and CI are not measured.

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

`scripts/benchmark.mjs` prepares and verifies both caches, alternates runner order, checks every timed invocation for 3/3 hits, and validates restored build artifacts. The numbers in the blog post come from hyperfine instead, to match how the other posts measure. Run it after `pnpm benchmark` has warmed both caches; it fetches hyperfine 2.0.0 with `nix run nixpkgs#hyperfine`:

```sh
nix develop -c sh scripts/hyperfine.sh        # cache hits
nix develop -c sh scripts/hyperfine-miss.sh   # cache misses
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
