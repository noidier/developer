import { test } from "node:test";
import assert from "node:assert/strict";
import { deliberate, Deadlock } from "./panel.js";
const config = {
  kind: "referee",
  context: {},
  panel: ["a", "b"],
  senior: "c",
  report: () => {},
};
test("all roles read every opening, then react and reach unanimity even against the initial senior", async () => {
  let reactions = 0;
  const r = await deliberate({
    ...config,
    ask: async (model, x) => {
      if (x.previous) {
        reactions++;
        assert.equal(x.previous.role, x.role);
        assert.equal(x.opinions.length, 6);
      }
      if (x.purpose.startsWith("Read")) assert.equal(x.opinions.length, 6);
      return {
        pass: x.previous ? true : model !== "c" && x.role !== "accuser",
        reason: x.role,
      };
    },
  });
  assert.equal(reactions, 6);
  assert.equal(r.record.rounds.length, 2);
  assert.ok(r.pass);
});
test("three split rounds yield all opinions, no senior override", async () => {
  await assert.rejects(
    deliberate({
      ...config,
      ask: async (model, x) => ({
        pass: x.role !== "defendant",
        reason: "test",
      }),
    }),
    (e) =>
      e instanceof Deadlock &&
      e.record.rounds.length === 3 &&
      e.record.rounds.every((r) => r.length === 6),
  );
});
