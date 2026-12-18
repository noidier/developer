import { recorder } from "./replay.js";
import { billing } from "./budget.js";
import { basename } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { fresh } from "./career.js";
const dir =
  process.env.FP_DATA ||
  fileURLToPath(new URL("../.data/first-principles/", import.meta.url));
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "world.sqlite"));
db.exec(
  "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS game (id INTEGER PRIMARY KEY, rev INTEGER, data TEXT)",
);
db.prepare("INSERT OR IGNORE INTO game VALUES(1,0,?)").run(
  JSON.stringify(fresh()),
);
const label = basename(dir);
const isTest = label.startsWith("fp-");
const names = {
  review: process.env.FP_VOTERS
    ? "Fallback & owner ruling"
    : "MCP · Research to victory",
  observer: "Browser · Depth rollback",
  clock: "Auto · Pause and return",
  playback: "Rewind & undo",
  sync: "MCP integrity checks",
  persistence: "Save integrity",
};
const tape = recorder(
  isTest
    ? names[label.split("-")[1]] || label
    : process.env.FP_DEV === "1"
      ? "Development lab"
      : "Player campaign",
  isTest ? "Test" : "Campaign",
  dir,
);
db.exec(
  "CREATE TABLE IF NOT EXISTS replay_outbox (rev INTEGER PRIMARY KEY, data BLOB)",
);
function publish() {
  for (const row of db
    .prepare("SELECT * FROM replay_outbox ORDER BY rev")
    .all()) {
    const { g, event, at, bill } = JSON.parse(gunzipSync(row.data).toString());
    tape.record(g, event, row.rev, at, bill);
    db.prepare("DELETE FROM replay_outbox WHERE rev=?").run(row.rev);
  }
}
export function saveReplay(title) {
  const { g, rev } = inspectIntegrity();
  publish();
  tape.record(g, "Saved state", rev, Date.now(), billing());
  return tape.save(title);
}
export function read() {
  const { rev, data } = db
    .prepare("SELECT rev,data FROM game WHERE id=1")
    .get();
  return { rev, g: JSON.parse(data) };
}
import { logRuling } from "./rulings.js";
db.exec(
  "CREATE TABLE IF NOT EXISTS ruling_queue (id TEXT PRIMARY KEY, data TEXT)",
);
export function flushRulings() {
  if (memory.scope !== "shared") return;
  for (const row of db.prepare("SELECT * FROM ruling_queue").all()) {
    logRuling(import.meta.dirname, JSON.parse(row.data));
    db.prepare("DELETE FROM ruling_queue WHERE id=?").run(row.id);
  }
}
import { gzipSync, gunzipSync } from "node:zlib";
db.exec(
  "CREATE TABLE IF NOT EXISTS frames (rev INTEGER PRIMARY KEY, data BLOB NOT NULL, digest TEXT NOT NULL)",
);
export function frame(rev) {
  const row = db.prepare("SELECT data,digest FROM frames WHERE rev=?").get(rev);
  if (!row) throw Error("No earlier turn available");
  const data = gunzipSync(row.data).toString();
  if (digest(data) !== row.digest) throw Error("Unverified history");
  const prev = JSON.parse(data);
  audit(prev);
  return prev;
}
export function write(rev, g, ruling, remember = true, event) {
  audit(g);
  const bill = billing();
  db.exec("BEGIN IMMEDIATE");
  try {
    const before = monitor();
    if (before.rev !== rev)
      throw Error("Another thread advanced the campaign. Inspect and retry.");
    if (!before.valid) throw Error("Unverified modification to campaign");
    audit(before.g);
    for (const k of ["months", "skill", "acumen", "runs"])
      if (g.meta[k] < before.g.meta[k])
        throw Error("Persistent progress cannot decrease");
    if (remember && before.g.world && !before.g.pending && !g.pending) {
      const prior = JSON.stringify(before.g);
      if (
        g.meta.runs === before.g.meta.runs &&
        g.world?.month >= before.g.world.month
      ) {
        db.prepare("INSERT INTO frames VALUES(?,?,?)").run(
          rev,
          gzipSync(prior),
          digest(prior),
        );
        g.head = rev;
      } else {
        // Campaign resets and depth deaths cannot be undone via playback.
        delete g.head;
      }
    }
    const data = JSON.stringify(g);
    db.prepare("UPDATE game SET rev=rev+1,data=? WHERE id=1").run(data);
    db.prepare(
      "UPDATE review SET rev=?,hash=?,checked=?,error=NULL WHERE id=1",
    ).run(rev + 1, digest(data), Date.now());
    if (ruling)
      db.prepare("INSERT INTO ruling_queue VALUES (?,?)").run(
        ruling.id,
        JSON.stringify(ruling),
      );
    if (g.world || g.pending) {
      const action =
        event ||
        ruling?.action ||
        (g.pending
          ? "Ruling requested"
          : g.world.month < before.g.world?.month
            ? "Rewind"
            : g.world.messages.at(-1)?.text || g.world.stage);
      const shot = gzipSync(
        JSON.stringify({
          g: { ...g, save: undefined },
          event: action,
          at: Date.now(),
          bill,
        }),
      );
      db.prepare("INSERT INTO replay_outbox VALUES (?,?)").run(rev + 1, shot);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  try {
    publish();
  } catch (error) {
    console.error("Replay queued:", error.message);
  }
}

import { audit } from "./audit.js";
import { createHash } from "node:crypto";
const digest = (data) => createHash("sha256").update(data).digest("hex");
db.exec(
  "CREATE TABLE IF NOT EXISTS review (id INTEGER PRIMARY KEY, rev INTEGER, hash TEXT, checked INTEGER, error TEXT)",
);
const state = db.prepare("SELECT rev,data FROM game WHERE id=1").get();
db.prepare("INSERT OR IGNORE INTO review VALUES (1,?,?,0,NULL)").run(
  state.rev,
  digest(state.data),
);
export function monitor() {
  const row = db
    .prepare(
      "SELECT game.rev,game.data,review.rev AS verified,hash,checked,error FROM game JOIN review USING(id) WHERE id=1",
    )
    .get();
  const { rev, checked, error } = row;
  return {
    rev,
    checked,
    error,
    valid: rev === row.verified && row.hash === digest(row.data),
    g: JSON.parse(row.data),
  };
}
export function inspectIntegrity() {
  const s = monitor();
  let failure = null;
  try {
    if (!s.valid) throw Error("Unverified modification to campaign");
    audit(s.g);
  } catch (e) {
    failure = e.message;
  }
  db.prepare("UPDATE review SET checked=?, error=? WHERE id=1 AND rev=?").run(
    Date.now(),
    failure,
    s.rev,
  );
  if (failure) throw Error("MCP integrity hold: " + failure);
  return { rev: s.rev, g: s.g };
}

// Review prompts live outside the rewindable timeline. Never serve private
// feedback or model text to the read-only observer.
import { account, memory } from "./memory.js";
db.exec(
  "CREATE TABLE IF NOT EXISTS flags (id TEXT PRIMARY KEY, uid INTEGER, receipt TEXT, answered INTEGER DEFAULT 0)",
);
export function flag(receipt) {
  db.prepare("INSERT INTO flags (id,uid,receipt) VALUES (?,?,?)").run(
    receipt.id,
    account.uid,
    JSON.stringify(receipt),
  );
}
export function pendingReviews() {
  return db
    .prepare(
      "SELECT receipt FROM flags WHERE uid=? AND answered=0 ORDER BY rowid DESC LIMIT 30",
    )
    .all(account.uid)
    .map((row) => JSON.parse(row.receipt));
}
export function feedback(id, text) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db
      .prepare("SELECT receipt FROM flags WHERE id=? AND uid=? AND answered=0")
      .get(id, account.uid);
    if (!row) throw Error("Unknown or answered review ID");
    const result = memory.record(JSON.parse(row.receipt), text);
    db.prepare("UPDATE flags SET answered=1 WHERE id=?").run(id);
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
