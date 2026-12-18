#!/bin/sh
# Measures local cache hits with hyperfine 2.0.0 (2 warmups, 10 runs).
# Run it inside the dev shell after `pnpm install`: nix develop -c sh scripts/hyperfine.sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p results/hyperfine
export CI=1 NO_COLOR=1 FORCE_COLOR=0

for task in lint fmt test build; do
  parallel="--parallel"
  [ "$task" = build ] && parallel=""
  turbo="node_modules/.bin/turbo run $task --cache=local:rw --cache-dir=.cache/turbo"
  vite_task="node_modules/.bin/vp run -r $parallel --cache $task"

  nix run nixpkgs#hyperfine -- --warmup 2 --runs 10 --export-json "results/hyperfine/$task.json" \
    -n turbo "$turbo" \
    -n "Vite Task" "$vite_task"

  # Every measured run must have been a full cache hit.
  $turbo 2>&1 | grep -q '3 cached, 3 total' || { echo "turbo $task was not a full cache hit"; exit 1; }
  $vite_task 2>&1 | grep -q '3/3 cache hit' || { echo "Vite Task $task was not a full cache hit"; exit 1; }
done
