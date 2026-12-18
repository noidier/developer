import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, start, biography, advance } from "./career.js";
import { Crew } from "./agents.js";
import { study } from "./research.js";
test("blind audit, historical reuse, unsupported leap and bad audit", async (t) => {
  const crew = new Crew();
  t.after(() => crew.close());
  const g = fresh();
  start(g, { target: 2040, years: 20, mode: "standard", goal: "queue" });
  for (const l of [
    "I worked on a farm",
    "My dad showed me ropes",
    "I checked my knots",
    "I am an apprentice",
  ])
    await biography(g, l);
  const params = {
    units: 2,
    count: 9,
    interval: 2,
    service: 7,
    project: "robots",
  };
  const result = await study(g, crew, params);
  assert.equal(result.model.data.at(-1), 35);
  assert.notEqual(result.model.thread, result.audit.thread);
  assert.equal((await study(g, crew, params)).elapsed, 0);
  advance(g, 4);
  assert.equal(
    (await study(g, crew, { ...params, units: 8 })).monthsReverted,
    4,
  );
  const bad = {
    ask: async (...args) => {
      const r = await crew.ask(...args);
      if (r.id === "ada") r.data[0]++;
      return r;
    },
  };
  assert.ok(
    (await study(g, bad, { ...params, units: 3 })).reason.includes("disagree"),
  );
  assert.equal(g.world.papers.length, 1);
});
test("a falsified hypothesis is a useful result and cannot support a downstream claim", async (t) => {
  const crew = new Crew();
  t.after(() => crew.close());
  const g = fresh();
  start(g, { target: 2040, years: 20, mode: "standard", goal: "fit" });
  for (const l of [
    "I worked on a farm",
    "My dad showed me ropes",
    "I checked my knots",
    "I am an apprentice",
  ])
    await biography(g, l);
  const r = await study(g, crew, {
    action: "fit",
    project: "wear",
    observations: [0, 1, 4, 9, 17],
  });
  assert.equal(r.supported, false);
  assert.deepEqual(r.differences, [0, 0, 0, 0, 1]);
  const { act } = await import("./game.js");
  assert.equal(
    (await act(g, crew, { action: "submit", text: "square", ids: ["1"] }))
      .verdict,
    "You lack depth",
  );
});
