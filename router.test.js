import { test } from "node:test";
import assert from "node:assert/strict";
import { routeQuery, observeRoutes } from "./router.js";
const panel = ["one", "two"],
  senior = "judge";
const run = (answers, kind = "referee", context = {}) => {
  const calls = [];
  let receipt;
  observeRoutes((r) => (receipt = r));
  const result = routeQuery({
    kind,
    context,
    panel,
    senior,
    ask: async (id) => {
      calls.push(id);
      if (answers[id] instanceof Error) throw answers[id];
      return answers[id];
    },
  });
  return {
    calls,
    result,
    get receipt() {
      return receipt;
    },
  };
};
const yes = { pass: true, reason: "demonstrated" },
  no = { pass: false, reason: "missing" };
test("same opinion with different prose stays on cheap tier", async () => {
  const q = run({ one: yes, two: { ...yes, reason: "sufficient" } });
  assert.deepEqual(await q.result, yes);
  assert.deepEqual(q.calls, panel);
  assert.equal(q.receipt.reason, "agreement");
});
test("dissent, abstention, provider failure, malformed votes escalate independently", async () => {
  for (const second of [
    no,
    { abstain: true },
    Error("offline"),
    { pass: "yes" },
  ]) {
    const q = run({ one: yes, two: second, judge: no });
    assert.deepEqual(await q.result, no);
    assert.deepEqual(q.calls, [...panel, senior]);
    assert.equal(q.receipt.escalated, true);
  }
});
test("no strong opinion blocks instead of acting", async () => {
  await assert.rejects(
    run({ one: yes, two: no, judge: { abstain: true } }).result,
    /unresolved/,
  );
});
test("route argument order is irrelevant, amount changes escalate", async () => {
  const one = { name: "business", args: { action: "found", amount: 1000 } };
  const two = { name: "business", args: { amount: 1000, action: "found" } };
  const ctx = { commands: [["business"]] };
  const a = run({ one, two }, "route", ctx);
  await a.result;
  assert.equal(a.calls.length, 2);
  const b = run(
    {
      one,
      two: { ...two, args: { amount: 2000, action: "found" } },
      judge: one,
    },
    "route",
    ctx,
  );
  await b.result;
  assert.equal(b.receipt.reason, "disagreement");
});
test("paraphrases stay local only if both lower readers confirm equivalence", async () => {
  const replies = {
    one: "I can test.",
    two: "I can run a test.",
    judge: "I need more data.",
  };
  for (const agree of [true, false]) {
    const out = await routeQuery({
      kind: "dialogue",
      panel,
      senior,
      context: {},
      ask: (model) => replies[model],
      compare: (id, texts) => {
        assert.equal(texts[0], replies[id]);
        return { equivalent: agree || id === "one" };
      },
    });
    assert.equal(out, agree ? replies.one : replies.judge);
  }
});
