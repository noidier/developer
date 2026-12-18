import { test } from "node:test";
import assert from "node:assert/strict";
import { Crew } from "./agents.js";
import { speak, judge } from "./model.js";
test(
  "Pi inference through actual NPC MCP thread",
  { skip: !process.env.FP_LIVE },
  async (t) => {
    const c = new Crew(speak);
    t.after(() => c.close());
    const r = await c.ask(
      {
        id: "sol",
        bio: "I build simulations",
        role: "researcher",
        name: "Sol",
      },
      {
        kind: "talk",
        year: 1991,
        question: "What would you check first in a warehouse simulation?",
      },
    );
    console.log(r.answer);
    assert.ok(r.answer.length > 15);
    const result = await judge({
      year: 1990,
      age: 20,
      line: "I studied repair with my father at his shop.",
    }).catch((e) => {
      if (!(e instanceof Deadlock)) throw e;
      assert.equal(e.record.rounds.length, 3);
      console.log("Unresolved live model votes, no automatic rejection");
      return null;
    });
    if (result) assert.equal(result.reject, false);
  },
);

import { groundedObjection, Deadlock } from "./panel.js";
import { handleSplit, decideCase } from "./rulings.js";
async function retryWithTestOwner(g, line, decision) {
  try {
    return await biography(g, line, judge);
  } catch (e) {
    if (!(e instanceof Deadlock)) throw e;
    assert.equal(e.record.rounds.length, 3);
    const { pending } = handleSplit(
      g,
      { action: "bio", text: line },
      e.record,
      true,
    );
    console.log("Three-way retry exhausted. Test owner ruling", decision);
    return (
      await decideCase(
        g,
        null,
        {
          id: pending.id,
          decision,
          reason: "Synthetic biography review fixture",
        },
        true,
      )
    ).result;
  }
}
import { fresh, start, biography } from "./career.js";
const grad = process.env.FP_SYNTHETIC
  ? "I graduated from TAFE in game development and have a year of experience."
  : "A game dev tafe grad with one year's experience";
const traveller = process.env.FP_SYNTHETIC
  ? "I travelled back from next century in my own time machine."
  : "I am a forgotten genius of a future generation that has reawakened in the past with nothing to my name except three month's salary and a broken time machine.";
test("speculation and invented evidence cannot reset a character", () => {
  for (const [quote, reason] of [
    [
      grad,
      "One year of experience is unlikely for a recent TAFE graduate in 1991.",
    ],
    ["just graduated", "The dates contradict each other."],
  ]) {
    assert.equal(groundedObjection(grad, quote, reason), false);
  }
});
test(
  "1991 character retry with Pi referee",
  { skip: !process.env.FP_LIVE },
  async () => {
    const g = fresh();
    start(g, {
      target: 2015,
      years: 20,
      goal: "Verify a quadratic model",
      mode: "standard",
    });
    const tape = (await import("./replay.js")).recorder(
      "1991 · Biography retry",
    );
    tape.record(g, "Begin");
    const first = await retryWithTestOwner(g, traveller, "reject");
    tape.record(g, "Time traveller · " + (first.reset ? "reset" : "accepted"));
    assert.equal(first.reset, true);
    const second = await retryWithTestOwner(g, grad, "allow");
    tape.record(g, "TAFE graduate · " + (second.reset ? "reset" : "accepted"));
    assert.equal(g.world.stage, "experience");
    assert.deepEqual(g.world.bio, [grad]);
    assert.equal(g.meta.runs, 1);
  },
);
