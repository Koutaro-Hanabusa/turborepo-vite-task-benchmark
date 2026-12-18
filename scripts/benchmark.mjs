import { createHash } from "node:crypto";
import { readdir, readFile, rm, mkdir, writeFile } from "node:fs/promises";
import { arch, platform, release } from "node:os";
import { delimiter, relative, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";

const root = resolve(import.meta.dirname, "..");
const turboBin = resolve(root, "node_modules/.bin/turbo");
const vpBin = resolve(root, "node_modules/.bin/vp");
const pnpmBin = resolve(root, "node_modules/.bin/pnpm");
const localBinDir = resolve(root, "node_modules/.bin");
const resultsDir = resolve(root, "results");
const logsDir = resolve(resultsDir, "logs");
const tasks = ["lint", "fmt", "test", "build"];
const runners = ["turbo", "viteTask"];
const warmupCount = readCount("--warmups", 3);
const measurementCount = readCount("--runs", 30);

if (measurementCount < 2 || measurementCount % 2 !== 0) {
  throw new Error("--runs must be an even integer of at least 2 so AB/BA ordering is balanced");
}

const commands = Object.fromEntries(
  tasks.flatMap((task) => [
    [
      `turbo:${task}`,
      {
        args: ["run", task, "--cache=local:rw", "--cache-dir=.cache/turbo", "--output-logs=full"],
        bin: turboBin,
      },
    ],
    [
      `viteTask:${task}`,
      {
        args: ["run", "-r", ...(task === "build" ? [] : ["--parallel"]), "--cache", task],
        bin: vpBin,
      },
    ],
  ]),
);

function readCount(flag, fallback) {
  const index = process.argv.indexOf(flag);
  if (index === -1) return fallback;
  const value = Number.parseInt(process.argv[index + 1], 10);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${flag} must be a non-negative integer`);
  }
  return value;
}

async function execute(runner, task) {
  const command = commands[`${runner}:${task}`];
  const startedAt = performance.now();
  const result = await new Promise((resolvePromise, reject) => {
    const child = spawn(command.bin, command.args, {
      cwd: root,
      env: {
        ...process.env,
        CI: "1",
        FORCE_COLOR: "0",
        NO_COLOR: "1",
        PATH: `${localBinDir}${delimiter}${process.env.PATH ?? ""}`,
        TURBO_TELEMETRY_DISABLED: "1",
        VP_NO_UPDATE_CHECK: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.once("error", reject);
    child.once("close", (code, signal) => {
      resolvePromise({
        code,
        signal,
        stderr: Buffer.concat(stderr).toString("utf8"),
        stdout: Buffer.concat(stdout).toString("utf8"),
      });
    });
  });
  const durationMs = performance.now() - startedAt;
  const output = `${result.stdout}${result.stderr}`;
  if (result.code !== 0) {
    throw new Error(`${runner} ${task} failed with ${result.code ?? result.signal}\n${output}`);
  }
  return { durationMs, output };
}

function assertThreeHits(runner, task, output) {
  const matches =
    runner === "turbo"
      ? /Cached:\s+3 cached,\s+3 total/.test(output)
      : /vp run:\s+3\/3 cache hit \(100%\)/.test(output);
  if (!matches) {
    throw new Error(`${runner} ${task} was not a 3/3 cache hit\n${output}`);
  }
}

async function removeDist() {
  await Promise.all([
    rm(resolve(root, "packages/core/dist"), { force: true, recursive: true }),
    rm(resolve(root, "packages/ui/dist"), { force: true, recursive: true }),
    rm(resolve(root, "apps/web/dist"), { force: true, recursive: true }),
  ]);
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    if (entry.isFile()) files.push(path);
  }
  return files;
}

async function hashDist() {
  const directories = [
    resolve(root, "packages/core/dist"),
    resolve(root, "packages/ui/dist"),
    resolve(root, "apps/web/dist"),
  ];
  const files = (await Promise.all(directories.map(listFiles))).flat().sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(relative(root, file));
    hash.update("\0");
    hash.update(await readFile(file));
    hash.update("\0");
  }
  return { files: files.map((file) => relative(root, file)), sha256: hash.digest("hex") };
}

async function prepareCaches() {
  await rm(resolve(root, ".cache/turbo"), { force: true, recursive: true });
  await rm(resolve(root, "node_modules/.vite/task-cache"), {
    force: true,
    recursive: true,
  });
  await removeDist();
  await mkdir(logsDir, { recursive: true });

  const verification = { runners: {} };
  for (const runner of runners) {
    verification.runners[runner] = {};
    for (const task of ["build", "lint", "fmt", "test"]) {
      if (task === "build") await removeDist();
      const cold = await execute(runner, task);
      const coldArtifacts = task === "build" ? await hashDist() : undefined;
      if (task === "build") await removeDist();
      const hit = await execute(runner, task);
      assertThreeHits(runner, task, hit.output);
      const restoredArtifacts = task === "build" ? await hashDist() : undefined;
      if (coldArtifacts && restoredArtifacts && coldArtifacts.sha256 !== restoredArtifacts.sha256) {
        throw new Error(`${runner} restored build artifact hash does not match cold output`);
      }
      const logName = `${runner}-${task}-cold-and-hit.log`;
      await writeFile(
        resolve(logsDir, logName),
        [
          `===== cold (${cold.durationMs.toFixed(3)} ms) =====`,
          cold.output,
          `===== immediate hit (${hit.durationMs.toFixed(3)} ms) =====`,
          hit.output,
        ]
          .join("\n")
          .replaceAll(root, "<repo>"),
      );
      verification.runners[runner][task] = {
        coldDurationMs: round(cold.durationMs),
        hitDurationMs: round(hit.durationMs),
        hitLog: `results/logs/${logName}`,
        ...(coldArtifacts
          ? {
              artifactCount: coldArtifacts.files.length,
              artifactSha256: coldArtifacts.sha256,
              restoredAfterDistRemoval: true,
            }
          : {}),
      };
    }
  }
  await writeFile(
    resolve(resultsDir, "cache-verification.json"),
    `${JSON.stringify(verification, null, 2)}\n`,
  );
  return verification;
}

async function timedWorkload(runner, workload) {
  const startedAt = performance.now();
  const outputs = [];
  const workloadTasks = workload === "suite" ? tasks : [workload];
  for (const task of workloadTasks) {
    const result = await execute(runner, task);
    assertThreeHits(runner, task, result.output);
    outputs.push(result.output);
  }
  return { durationMs: performance.now() - startedAt, outputs };
}

async function measureWorkload(workload) {
  for (let index = 0; index < warmupCount; index += 1) {
    const order = index % 2 === 0 ? runners : [...runners].reverse();
    for (const runner of order) await timedWorkload(runner, workload);
  }

  const samples = { turbo: [], viteTask: [] };
  for (let pair = 0; pair < measurementCount; pair += 1) {
    const order = pair % 2 === 0 ? runners : [...runners].reverse();
    for (const [position, runner] of order.entries()) {
      const result = await timedWorkload(runner, workload);
      samples[runner].push({
        durationMs: round(result.durationMs),
        orderInPair: position + 1,
        pair: pair + 1,
      });
    }
  }

  return {
    samples,
    stats: {
      turbo: summarize(samples.turbo.map(({ durationMs }) => durationMs)),
      viteTask: summarize(samples.viteTask.map(({ durationMs }) => durationMs)),
    },
  };
}

function summarize(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const mean = values.reduce((total, value) => total + value, 0) / values.length;
  const variance = values.reduce((total, value) => total + (value - mean) ** 2, 0) / values.length;
  const middle = sorted.length / 2;
  const median =
    sorted.length % 2 === 0
      ? (sorted[middle - 1] + sorted[middle]) / 2
      : sorted[Math.floor(middle)];
  return {
    meanMs: round(mean),
    medianMs: round(median),
    minMs: round(sorted[0]),
    p95Ms: round(sorted[Math.ceil(sorted.length * 0.95) - 1]),
    stdevMs: round(Math.sqrt(variance)),
  };
}

function round(value) {
  return Number(value.toFixed(3));
}

function commandVersion(binary, args = ["--version"]) {
  const result = spawnSync(binary, args, { cwd: root, encoding: "utf8" });
  return `${result.stdout}${result.stderr}`.trim();
}

function markdown(result) {
  const rows = Object.entries(result.workloads).flatMap(([workload, data]) => {
    const ratio = data.stats.turbo.medianMs / data.stats.viteTask.medianMs;
    return runners.map((runner) => {
      const stats = data.stats[runner];
      return `| ${workload} | ${runner} | ${stats.medianMs.toFixed(3)} | ${stats.p95Ms.toFixed(3)} | ${stats.minMs.toFixed(3)} | ${stats.meanMs.toFixed(3)} | ${stats.stdevMs.toFixed(3)} | ${runner === "viteTask" ? `${ratio.toFixed(3)}x` : "—"} |`;
    });
  });

  return `# Local cache-hit benchmark results

- Environment: Node ${result.environment.node}, ${result.environment.arch} macOS ${result.environment.macosProductVersion} (${result.environment.osRelease})
- Runners: turbo ${result.environment.turbo}, vite-plus ${result.environment.vitePlus}
- Protocol: ${result.protocol.warmupsPerRunner} warmups + ${result.protocol.measurementsPerRunner} measured samples per runner/workload, alternating AB/BA order
- Timing: wall-clock, child stdout/stderr captured in memory; each measured command was required to report 3/3 local cache hits
- p95: nearest-rank; stdev: population standard deviation

| Workload | Runner | Median (ms) | p95 (ms) | Min (ms) | Mean (ms) | Stdev (ms) | Turbo/Vite median |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
${rows.join("\n")}

The ratio is shown on the Vite Task row. A value above 1 means Vite Task had the lower median; below 1 means Turbo had the lower median. \`suite\` invokes lint, fmt, test, then build sequentially and includes all four CLI startups and captured output.
`;
}

await mkdir(resultsDir, { recursive: true });
await Promise.all([
  rm(resolve(resultsDir, "benchmark.json"), { force: true }),
  rm(resolve(resultsDir, "benchmark.md"), { force: true }),
]);
const verification = await prepareCaches();
const workloads = {};
for (const workload of [...tasks, "suite"]) {
  process.stdout.write(`Measuring ${workload}...\n`);
  workloads[workload] = await measureWorkload(workload);
}

const result = {
  environment: {
    arch: arch(),
    macosProductVersion: commandVersion("sw_vers", ["-productVersion"]),
    node: process.version,
    osRelease: release(),
    platform: platform(),
    pnpm: commandVersion(pnpmBin),
    turbo: commandVersion(turboBin),
    vitePlus: commandVersion(vpBin).split("\n")[0].replace(/^vp v/, ""),
  },
  protocol: {
    capture: "stdout and stderr captured in memory",
    cache: "local only",
    measurementsPerRunner: measurementCount,
    order: "alternating AB/BA pairs; A=turbo, B=viteTask",
    p95: "nearest-rank",
    stdev: "population",
    warmupsPerRunner: warmupCount,
  },
  verification,
  workloads,
};

for (const data of Object.values(result.workloads)) {
  data.speedRatioTurboMedianOverViteTaskMedian = round(
    data.stats.turbo.medianMs / data.stats.viteTask.medianMs,
  );
}

await writeFile(resolve(resultsDir, "benchmark.json"), `${JSON.stringify(result, null, 2)}\n`);
await writeFile(resolve(resultsDir, "benchmark.md"), markdown(result));
process.stdout.write("Saved results/benchmark.json and results/benchmark.md\n");
