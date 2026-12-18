import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { isolatedGame } from "./isolated.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("external stdio client and persisted playthrough", async (t) => {
  const dir = await isolatedGame();
  const connect = async () => {
    const c = new Client({ name: "player", version: "1" });
    await c.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["server.js"],
        cwd: dir,
        env: { ...process.env, FP_DATA: dir },
      }),
    );
    t.after(() => c.close());
    return c;
  };
  let c = await connect();
  const call = async (name, args = {}) => {
    const r = await c.callTool({ name, arguments: args }, undefined, {
      timeout: 240000,
    });
    assert.ok(!r.isError, r.content[0].text);
    const reply = JSON.parse(r.content[0].text);
    if (reply.pending && name !== "inspect") {
      assert.equal(reply.pending.record.rounds.length, 3);
      const resolved = await call("rule", {
        id: reply.pending.id,
        decision: "allow",
        reason: "Test fixture permits this documented action.",
      });
      return resolved.result;
    }
    return reply;
  };
  assert.equal((await c.listTools()).tools.length, 21);
  assert.ok((await call("inspect")).next);
  if (!process.env.FP_LIVE) return;
  await call("start", {
    goal: "Verify a quadratic law for five samples in simulation",
    years: 20,
    target: 2020,
    mode: "standard",
  });
  for (const text of [
    "I grew up helping my father repair motors.",
    "I used a meter to test connections under his supervision.",
    "I checked the loose lead and repeated the test.",
    "I am a junior repair trainee still learning motor diagnostics.",
  ]) {
    const r = await call("bio", { text });
    assert.ok(!r.reset, JSON.stringify(r));
  }
  await call("chat", {
    id: "ada",
    text: "How would you check a timing simulation?",
  });
  const probe = await call("investigate", {
    text: "When will 8 jobs finish on two machines if a job arrives every 3 ticks and takes 5 ticks?",
  });
  assert.equal(probe.outcome.model.data.at(-1), 26);
  await call("fit", { project: "area", observations: [0, 1, 4, 9, 16] });
  await call("career", { action: "advance", months: 4 });
  const result = await call("study", {
    project: "leap",
    units: 6,
    count: 5,
    interval: 1,
    service: 2,
  });
  assert.equal(result.monthsReverted, 4);
  await c.close();
  c = await connect();
  const w = await call("inspect");
  assert.equal(w.cash, 1000);
  assert.equal(w.meta.months, 6);
  assert.equal((await call("paper", { id: "2" })).supported, true);
  const verdict = await call("submit", {
    text: "Our five measurements at x=0 through 4 match y=x squared exactly.",
    ids: ["2"],
    final: true,
  });
  assert.equal(verdict.stage, "won", JSON.stringify(verdict));
});
