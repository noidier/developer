import { testActions } from "./replay.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./career.js";
import { Crew } from "./agents.js";
import { act } from "./game.js";
test("career, reporting, hard mode interview, hiring, delegation, promotion, liquidation", async (t) => {
  const crew = new Crew();
  t.after(() => crew.close());
  const g = fresh(),
    run = testActions(
      "Career · Interview to liquidation",
      g,
      (action, extra = {}) => act(g, crew, { action, ...extra }),
    );
  await run("start", { goal: "AI", years: 20, target: 2010, mode: "hard" });
  for (const text of [
    "Raised with motors",
    "I repaired a pump",
    "Checked seals for leaks",
    "Junior repair trainee",
  ])
    await run("bio", { text });
  const w = g.world;
  await assert.rejects(run("found", { text: "A", amount: 1000 }));
  await run("apply");
  assert.equal(
    (
      await run("interview", {
        text: "I tested a repaired pump and checked for leaks.",
      })
    ).hired,
    true,
  );
  await run("chat", { id: "ada", text: "Hello Ada" });
  assert.equal(
    (await run("inspect", { id: "iris" })).messages.at(-1).who,
    "ada",
  );
  await run("advance", { months: 8 });
  await run("provoke");
  const { id: company } = await run("found", { text: "A", amount: 2000 });
  await run("invite", { id: "sol", company });
  await run("recruit", { company, specialty: "manager" });
  const [id, other] = w.room.ids;
  await run("shortlist", { ids: [id] });
  await assert.rejects(run("shortlist", { ids: [other] }));
  await run("interview", { id, text: "Your past projects?" });
  await run("hire", { id });
  await run("join", { company });
  await assert.rejects(run("fire", { company, id }));
  await run("advance", { months: 1 });
  await run("promote", { company, text: "runway crisis" });
  await run("fire", { company, id });
  await run("liquidate", { company });
  assert.equal(w.work, null);
  assert.equal(w.cash, 2900);
});
test("dated citation and product revenue survive a rollback without duplicated sales", async (t) => {
  const crew = new Crew();
  t.after(() => crew.close());
  const g = fresh(),
    run = testActions(
      "Research · Launch, rollback and correction",
      g,
      (action, extra = {}) =>
        act(g, crew, { action, ...extra }, null, async () => ({ pass: true })),
    );
  await run("start", {
    goal: "robotics",
    years: 20,
    target: 2015,
    mode: "easy",
  });
  for (const text of [
    "Raised with motors",
    "I repaired a pump",
    "Checked seals for leaks",
    "Junior repair trainee",
  ])
    await run("bio", { text });
  const reply = await run("chat", {
    id: "ada",
    text: "robot navigation and transformer models",
  });
  assert.match(reply.answer, /AIM-864/);
  assert.doesNotMatch(reply.answer, /1706.03762/);
  await run("advance", { months: 12 });
  await run("quit");
  await assert.rejects(run("found", { amount: 4200, text: "Orbit" }));
  const { id: company } = await run("found", {
    amount: 4200,
    id: "sol",
    text: "Orbit",
  });
  await run("invite", { company, id: "ada" });
  await run("fit", { project: "growth", observations: [1, 2, 3, 4, 5] });
  await run("launch", { company, text: "Growth report", ids: ["1"] });
  const before = g.world.companies[company].cash;
  await run("advance", { months: 2 });
  assert.equal(g.world.companies[company].cash, before + 400);
  await run("study", { units: 7, project: "test" });
  assert.equal(g.world.companies[company].cash, before);
  await run("fit", { project: "growth", observations: [1, 2, 3, 4, 5, 6] });
  const out = await run("correct", { id: "1", observations: [1, 2, 3, 4, 6] });
  assert.deepEqual(out.withdrawn, [1, 2]);
  assert.deepEqual(out.suspended, ["Growth report"]);
  assert.equal(g.world.companies[company].products[0].remaining, 0);
});
