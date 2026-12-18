import { isolatedGame } from "./isolated.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { userInfo } from "node:os";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test(
  "real Pi fallback flags a response and saves explicit feedback in a separate test installation",
  {
    skip:
      !process.env.FP_LIVE ||
      userInfo().homedir !== "/Users/noidier" ||
      userInfo().uid !== 501 ||
      userInfo().username !== "noidier",
  },
  async (t) => {
    const temp = await isolatedGame();
    async function connect() {
      const c = new Client({ name: "feedback-test", version: "1" });
      await c.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: ["server.js"],
          cwd: temp,
          env: {
            ...process.env,
            FP_DATA: temp,
            FP_VOTERS: "fp-unavailable-one,fp-unavailable-two",
          },
        }),
      );
      t.after(() => c.close());
      return c;
    }
    let c = await connect();
    const call = async (name, args = {}) => {
      const r = await c.callTool({ name, arguments: args }, undefined, {
        timeout: 240000,
      });
      assert.ok(!r.isError, r.content[0].text);
      return JSON.parse(r.content[0].text);
    };
    const proposal = await call("propose", {
      text: "Verify a quadratic model by 2015, 20 years, standard.",
    });
    const [flag] = proposal.routes;
    assert.equal(flag.reason, "incomplete");
    assert.equal(proposal.proposal.args.target, 2015);
    assert.equal((await call("reviews")).flags[0].id, flag.id);
    const text = "Keep the target year exactly as stated.";
    assert.equal(
      (await call("feedback", { id: flag.id, text })).scope,
      "shared",
    );
    assert.equal((await call("reviews")).flags.length, 0);
    const md = readFileSync(join(temp, "memory.md"), "utf8");
    assert.ok(md.includes(text));
    assert.ok(!md.includes("2015"));
    await assert.rejects(call("feedback", { id: flag.id, text }), /answered/);
    assert.equal((await call("inspect")).stage, undefined);
    const hold = await call("start", proposal.proposal.args);
    assert.equal(hold.pending.record.rounds.length, 3);
    await c.close();
    c = await connect();
    const pending = (await call("inspect")).pending;
    assert.equal(pending.id, hold.pending.id);
    const decision = {
      id: pending.id,
      decision: "allow",
      reason: "A feasible test schedule.",
    };
    await call("rule", decision);
    assert.equal((await call("inspect")).stage, "intro");
    await assert.rejects(call("rule", decision));
    assert.equal(
      readFileSync(join(temp, "RULINGS.md"), "utf8").split(decision.reason)
        .length,
      2,
    );
  },
);
