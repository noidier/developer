import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, start, advance } from "./career.js";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
test("replay keeps invalidated frames and named saves stop at the saved turn", async () => {
  process.env.FP_REPLAY_DIR = mkdtempSync(join(tmpdir(), "fp-cinema-"));
  const { recorder, library, readReplay } = await import("./replay.js");
  const tape = recorder("test"),
    g = fresh();
  start(g, { years: 20, target: 2015, mode: "standard", goal: "test" });
  tape.record(g, "start");
  advance(g, 3);
  tape.record(g, "advance");
  const { id } = tape.save("before");
  g.world.month = 0;
  tape.record(g, "rewound");
  assert.equal(library().length, 2);
  const cards = library();
  assert.equal(cards.find((r) => r.id === id).milestones.at(-1).i, 1);
  const marks = cards.find((r) => r.id === tape.run).milestones;
  assert.match(marks.at(-1).title, /Rewound/);
  for (const m of marks) {
    assert.equal(m.summary.split(/\. +/).length, 2);
    assert.equal(m.summary, readReplay(tape.run, m.i).summary);
  }
  assert.equal(readReplay(id).length, 2);
  assert.equal(readReplay(tape.run).length, 3);
  assert.equal(readReplay(id, 1).world.month, 3);
  assert.equal(readReplay(tape.run, 2).world.month, 0);
  assert.throws(() => readReplay(id, 2));
});
