import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./career.js";
import { Crew } from "./agents.js";
import { act } from "./game.js";
import { library, recorder } from "./replay.js";

for (const [years, title, goal] of [
  [
    5,
    "Queue capacity",
    "Compare one and two machines in a scheduling simulation",
  ],
  [
    8,
    "Evidence review",
    "Check a quadratic forecast against held-out observations",
  ],
  [
    12,
    "Product lifecycle",
    "Release a simulated growth report and verify its sales period",
  ],
]) {
  test(title + " · " + years + " elapsed years", async (t) => {
    const g = fresh(),
      crew = new Crew();
    t.after(() => crew.close());
    const tape = recorder(
      title,
      process.env.FP_SUITE || "Controlled scenarios",
    );
    const run = async (action, args = {}) => {
      const result = await act(
        g,
        crew,
        { action, ...args },
        null,
        async (job) => ({
          pass: job.claim !== "Physical proof",
          reason: "Controlled test of evidence scope",
        }),
      );
      tape.record(g, action + (result?.verdict ? " · " + result.verdict : ""));
      return result;
    };
    await run("start", { goal, years: 20, target: 2020, mode: "standard" });
    for (const text of [
      "I studied simulation at college",
      "I timed queues with a tutor",
      "I verified the timings by hand",
      "I am a trainee still learning to model queues",
    ])
      await run("bio", { text });
    const fit = () =>
      run("fit", { project: "Growth", observations: [0, 1, 4, 9, 16] });
    if (years === 5) {
      for (const units of [1, 2]) {
        await run("advance", { months: 29 });
        await run("study", {
          project: "Queue",
          units,
          count: 10,
          interval: 2,
          service: 5,
        });
      }
      assert.equal(g.world.papers.length, 2);
      assert.ok(
        g.world.papers[1].model.data.at(-1) <
          g.world.papers[0].model.data.at(-1),
      );
    } else if (years === 8) {
      await run("advance", { months: 47 });
      await fit();
      await run("advance", { months: 12 });
      const rejected = await run("submit", {
        text: "Physical proof",
        ids: ["1"],
        final: true,
      });
      assert.equal(rejected.monthsReverted, 12);
      await run("advance", { months: 36 });
      await run("submit", {
        text: "The five observations satisfy y = x squared.",
        ids: ["1"],
        final: true,
      });
      assert.equal(g.world.stage, "won");
      assert.equal(g.world.claims.length, 1);
    } else {
      for (let i = 0; i < 2; i++) await run("advance", { months: 65 });
      await run("quit");
      const { id: company } = await run("found", {
        text: "Parabola",
        amount: 20000,
        id: "sol",
      });
      await run("invite", { company, id: "ada" });
      await fit();
      await run("launch", { company, text: "Growth forecast", ids: ["1"] });
      await run("advance", { months: 12 });
      assert.equal(g.world.companies[company].products[0].remaining, 0);
    }
    const card = library().find((r) => r.id === tape.run);
    assert.equal(card.duration, years * 12);
    assert.ok(card.milestones.length <= 5);
    if (years === 8) assert.equal(g.world.month, 84);
  });
}
