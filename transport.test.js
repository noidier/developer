import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
test("MCP dev requires prepaid Auto, accepts pause, and keeps manual controls available", async (t) => {
  const c = new Client({ name: "control-test", version: "1" });
  const dir = mkdtempSync(join(tmpdir(), "fp-clock-"));
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["server.js"],
      cwd: import.meta.dirname,
      env: {
        ...process.env,
        FP_DATA: dir,
        FP_DEV: "1",
        FP_PROVIDER: "openrouter",
      },
    }),
  );
  t.after(() => c.close());
  const send = async (name, args = {}) => {
    const r = await c.callTool({ name, arguments: args });
    assert.ok(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  await delay(700);
  const initial = await send("inspect");
  assert.ok(
    initial.playback.auto && initial.playback.fast && initial.playback.paused,
  );
  assert.equal(initial.billing.remaining, 0);
  await send("career", { action: "advance", months: 1 });
  await send("playback", { command: "skip-back" });
  assert.equal((await send("inspect")).month, 0);
  await send("playback", { command: "return" });
  assert.equal((await send("inspect")).month, 1);
  if (!process.env.FP_PAID_TEST) return;
  await send("reserve", { tokens: 30000 });
  await delay(1550);
  await send("playback", { command: "pause" });
  const paused = await send("inspect");
  assert.equal(paused.month, 1);
  assert.equal(paused.playback.paused, true);
  assert.ok(paused.billing.remaining < 30000);
  console.log("After pause", paused.billing);
  await delay(1200);
  assert.equal((await send("inspect")).month, 1);
});
