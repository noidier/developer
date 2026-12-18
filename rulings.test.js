import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, start, advance, biography } from "./career.js";
import { decideCase, handleSplit, logRuling } from "./rulings.js";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const config = { years: 20, target: 2015, mode: "standard", goal: "test" };
const record = { rounds: [[], [], []] };
test("ordinary players return to prior save and retain lifetime time", async () => {
  const g = fresh();
  start(g, config);
  for (const t of [
    "I repaired motors",
    "I tried testing circuits",
    "I retried after a short",
    "Junior repairer in training",
  ])
    await biography(g, t);
  advance(g, 3);
  assert.equal(
    handleSplit(g, { action: "train" }, record, false).monthsReverted,
    3,
  );
  assert.equal(g.world.cash, 0);
  assert.equal(g.meta.months, 3);
  assert.equal(g.pending, undefined);
});
test("owner decision applies once to the pending action and logs once", async () => {
  const g = fresh();
  start(g, config);
  handleSplit(
    g,
    { action: "bio", text: "I am a junior game developer" },
    record,
    true,
  );
  const args = {
    id: g.pending.id,
    reason: "Credible junior background",
    decision: "allow",
  };
  await assert.rejects(decideCase(g, null, args, false));
  const { ruling } = await decideCase(g, null, args, true);
  assert.equal(g.world.stage, "experience");
  await assert.rejects(decideCase(g, null, args, true));
  const dir = mkdtempSync(join(tmpdir(), "fp-rulings-"));
  logRuling(dir, ruling);
  logRuling(dir, ruling);
  assert.equal(
    readFileSync(join(dir, "RULINGS.md"), "utf8").split(args.reason).length,
    2,
  );
});
