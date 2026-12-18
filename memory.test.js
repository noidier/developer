import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryStore } from "./memory.js";
test("only owner feedback is shared, personal guidance stays private and scoped", () => {
  const root = mkdtempSync(join(tmpdir(), "fp-memory-"));
  const admin = memoryStore(root, {
    uid: 501,
    username: "noidier",
    homedir: "/Users/noidier",
  });
  const a = memoryStore(root, {
    uid: 502,
    username: "other",
    homedir: join(root, "a"),
  });
  const b = memoryStore(root, {
    uid: 501,
    username: "noidier",
    homedir: join(root, "b"),
  });
  const r = {
    escalated: true,
    kind: "biography",
    id: "123",
    preview: "never shared",
  };
  admin.record(r, "Allow placements.");
  a.record(r, "My preference");
  assert.equal(statSync(a.file).mode & 0o777, 0o600);
  assert.deepEqual(b.read(r.kind), {
    shared: ["Allow placements."],
    personal: [],
  });
  assert.deepEqual(a.read(r.kind).personal, ["My preference"]);
  assert.deepEqual(a.read("dialogue").personal, []);
  assert.ok(!readFileSync(admin.file, "utf8").includes("never shared"));
  assert.throws(() => b.record({ ...r, escalated: false }, "unflagged"));
});
