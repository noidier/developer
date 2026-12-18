import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
test("idle MCP heartbeat, stale Pi proposal and mandatory verification", async (t) => {
  process.env.FP_DATA = mkdtempSync(join(tmpdir(), "fp-sync-"));
  const { monitor, write, flag } = await import("./storage.js");
  const { fresh, start } = await import("./career.js");
  const g = fresh();
  start(g, { years: 20, mode: "standard", target: 2015, goal: "math" });
  write(0, g);
  const c = new Client({ name: "sync-test", version: "1" });
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["server.js"],
      cwd: import.meta.dirname,
      env: process.env,
    }),
  );
  t.after(() => c.close());
  const cmd = (name, args = {}) => c.callTool({ name, arguments: args });
  const initial = monitor();
  await delay(3200);
  const next = monitor();
  assert.ok(next.checked > initial.checked);
  assert.deepEqual(next.g, initial.g);
  assert.equal(next.rev, initial.rev);
  assert.ok(
    (await cmd("bio", { expectedRevision: 0, text: "I work with computers" }))
      .isError,
  );
  assert.equal(monitor().rev, 1);
  flag({ escalated: true, id: "abc123", kind: "dialogue", preview: "sample" });
  assert.equal(
    JSON.parse((await cmd("reviews")).content[0].text).flags[0].id,
    "abc123",
  );
  assert.ok(
    (await cmd("feedback", { id: "unknown", text: "invalid" })).isError,
  );
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(process.env.FP_DATA, "world.sqlite"));
  db.exec("UPDATE game SET data=json_set(data,'$.world.cash',9000000)");
  db.close();
  assert.ok(
    (
      await cmd("career", { action: "advance", months: 1 })
    ).content[0].text.includes("integrity hold"),
  );
  assert.equal(monitor().valid, false);
});
