import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fresh, start, advance } from "./career.js";
test("reject stale concurrent writers", async () => {
  process.env.FP_DATA = mkdtempSync(join(tmpdir(), "fp-persistence-"));
  const { read, write } = await import("./storage.js");
  const a = read(),
    b = read();
  a.g.meta.months = 1;
  write(a.rev, a.g);
  assert.throws(() => write(b.rev, b.g), /Another thread/);
  assert.equal(read().g.meta.months, 1);
});
test("future careers last longer and death restarts an unfinished long campaign", () => {
  const g = fresh(),
    setup = { goal: "A long career", years: 110, mode: "hard", target: 2100 };
  start(g, setup);
  const early = g.world.retire;
  start(g, { ...setup, target: 2250 });
  assert.ok(g.world.retire > early);
  const age = g.world.death;
  g.meta.acumen = 5;
  let retired = false;
  for (let i = 0; i < 15 && g.meta.runs === 2; i++)
    if (advance(g, 120)?.retired) retired = true;
  assert.ok(retired);
  assert.equal(g.meta.runs, 3);
  assert.equal(g.meta.acumen, 5);
  assert.equal(g.meta.months, (age - 20) * 12);
});
test("MCP hold on invalid finances, forged revisions and decreasing persistent time", async () => {
  const { inspectIntegrity, write, monitor } = await import("./storage.js");
  const { rev, g } = inspectIntegrity();
  start(g, { years: 20, target: 2015, mode: "standard", goal: "test" });
  g.world.cash = -1;
  assert.throws(() => write(rev, g), /personal cash/);
  assert.equal(monitor().rev, rev);
  g.world.cash = 0;
  g.meta.months = 0;
  assert.throws(() => write(rev, g), /decrease/);
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(process.env.FP_DATA, "world.sqlite"));
  db.exec("UPDATE game SET data=json_set(data,'$.meta.skill',999)");
  assert.throws(inspectIntegrity, /integrity hold/);
  assert.equal(monitor().valid, false);
  db.close();
});
