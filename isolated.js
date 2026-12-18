import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir, userInfo } from "node:os";
import {
  mkdtempSync,
  copyFileSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  existsSync,
} from "node:fs";
export async function isolatedGame() {
  process.env.FP_REPLAY_DIR ??= join(
    import.meta.dirname,
    "../.data/first-principles-replays",
  );
  const temp = mkdtempSync(join(tmpdir(), "fp-review-"));
  // Copy the runtime so this test never writes to the installed shared memory.
  for (const name of readdirSync(import.meta.dirname).filter(
    (x) => x.endsWith(".js") || x === "package.json",
  ))
    copyFileSync(join(import.meta.dirname, name), join(temp, name));
  const modules = join(temp, "node_modules");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(modules);
  for (const name of ["@modelcontextprotocol", "zod", "@earendil-works"]) {
    const local = join(import.meta.dirname, "node_modules", name);
    symlinkSync(
      existsSync(local)
        ? local
        : join(import.meta.dirname, "../node_modules", name),
      join(modules, name),
    );
  }
  return temp;
}
