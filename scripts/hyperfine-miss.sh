#!/bin/sh
# Measures cache misses with hyperfine 2.0.0 (2 warmups, 10 runs): every run executes the tasks and writes the cache.
# Run it inside the dev shell after `pnpm install`: nix develop -c sh scripts/hyperfine-miss.sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p results/hyperfine-miss
export CI=1 NO_COLOR=1 FORCE_COLOR=0

for task in lint fmt test build; do
  parallel="--parallel"
  [ "$task" = build ] && parallel=""
  # Turbo can skip reading its cache and still write it. Vite Task has no such flag,
  # so its task cache is cleared before each run instead (untimed).
  turbo="node_modules/.bin/turbo run $task --cache=local:w --cache-dir=.cache/turbo"
  vite_task="node_modules/.bin/vp run -r $parallel --cache $task"
  clean="node_modules/.bin/vp cache clean"

  nix run nixpkgs#hyperfine -- --warmup 2 --runs 10 --export-json "results/hyperfine-miss/$task.json" \
    --prepare true --prepare "$clean" \
    -n turbo "$turbo" \
    -n "Vite Task" "$vite_task"

  # Every measured run must have executed all three package tasks.
  $turbo 2>&1 | grep -q '0 cached, 3 total' || { echo "turbo $task was not a full cache miss"; exit 1; }
  $clean > /dev/null
  $vite_task 2>&1 | grep -q '0/3 cache hit' || { echo "Vite Task $task was not a full cache miss"; exit 1; }
done
