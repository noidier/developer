import { test } from "node:test";
import assert from "node:assert/strict";
import { Crew } from "./agents.js";
test("separate persistent MCP clients see only assigned history", async (t) => {
  const c = new Crew((j) => j.history[0].text);
  t.after(() => c.close());
  const ask = (id) =>
    c.ask({ id }, { kind: "talk" }, [{ text: id + " secret" }]);
  const [a, b] = await Promise.all(["ada", "sol"].map(ask));
  assert.notEqual(a.thread, b.thread);
  assert.equal(a.answer, "ada secret");
  assert.equal(b.answer, "sol secret");
  assert.equal((await ask("ada")).thread, a.thread);
});
