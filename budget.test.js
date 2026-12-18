import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("reserve survives interruption, no price inference, exact charge counted once", async () => {
  process.env.FP_DATA = mkdtempSync(join(tmpdir(), "fp-ledger-"));
  const { allocate, reserve, billing, receipt } = await import("./budget.js");
  allocate(10000);
  const settle = reserve(4000);
  assert.throws(() => reserve(6500), /Auto paused/);
  const receive = receipt("example", true);
  receive({ id: "gen-1", usage: { total_tokens: 792 } });
  assert.equal(billing().usd, null);
  assert.equal(billing().pending, 1);
  settle(792);
  settle(10);
  assert.equal(billing().remaining, 9208);
  const actual = {
    id: "gen-1",
    usage: { cost: 0.00002114, total_tokens: 792 },
  };
  receive(actual);
  receive(actual);
  assert.equal(billing().confirmed, 1);
  assert.equal(billing().usd, 0.00002114);
  receipt(
    "second",
    true,
  )({ id: "gen-2", usage: { cost: 0, total_tokens: 123 } });
  assert.equal(billing().confirmed, 2);
  assert.equal(billing().pending, 0);
});
test("only completed turns with all provider charges contribute to average", async () => {
  const { receipt, billing, completeTurn } = await import("./budget.js");
  const r = receipt("sample", true, "turn1");
  receipt("sample", true, "turn1")({ id: "gen-3", usage: { cost: 0.001 } });
  completeTurn("turn1");
  assert.equal(billing().samples, 0);
  r({ id: "gen-4", usage: { cost: 0.002 } });
  receipt("sample", true, "interrupted")({ id: "gen-5", usage: { cost: 0.1 } });
  assert.equal(billing().mean, 0.003);
  assert.equal(billing().samples, 1);
});
