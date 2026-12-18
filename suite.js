import { spawnSync } from "node:child_process";
import { readdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fresh } from "./career.js";
import { recorder, archive } from "./replay.js";
import { remote, voters, referee } from "./router.js";
const group =
  (process.env.FP_LIVE ? (remote ? "OpenRouter" : "Ollama") : "Offline") +
  " · " +
  new Date().toLocaleString("en-AU");
const report = recorder("Test results", group);
const env = {
  ...process.env,
  FP_SUITE: group,
  FP_SYNTHETIC: "1",
  FP_REPLAY_DIR: archive,
  FP_DATA: mkdtempSync(join(tmpdir(), "fp-suite-")),
};
console.log(group, voters, referee);
let passed = 0,
  failed = 0,
  skipped = 0;
for (const file of readdirSync(import.meta.dirname)
  .filter((f) => f.endsWith(".test.js"))
  .sort()) {
  console.log(file);
  const result = spawnSync(
    process.execPath,
    ["--test", "--test-reporter=tap", file],
    {
      cwd: import.meta.dirname,
      encoding: "utf8",
      env: file === "memory.test.js" ? { ...env, FP_SYNTHETIC: "0" } : env,
    },
  );
  if (result.status !== 0) {
    process.exitCode = 1;
    console.log(result.stdout, result.stderr);
  }
  let found = false;
  for (const [, bad, name, skip] of result.stdout.matchAll(
    /^(not )?ok \d+ - (.*?)( # SKIP.*)?$/gm,
  )) {
    found = true;
    const status = bad ? "FAIL" : skip ? "SKIP" : "PASS";
    if (bad) failed++;
    else if (skip) skipped++;
    else passed++;
    report.record(fresh(), status + " · " + name);
    console.log(status, name);
  }
  if (!found) {
    failed++;
    process.exitCode = 1;
    report.record(fresh(), "FAIL · " + file);
  }
}
console.log({ passed, failed, skipped });
report.record(
  fresh(),
  passed + " passed · " + failed + " failed · " + skipped + " skipped",
);
