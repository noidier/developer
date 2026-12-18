import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";

export const archive =
  process.env.FP_REPLAY_DIR ||
  join(import.meta.dirname, "../.data/first-principles-replays");
mkdirSync(archive, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(archive, "replays.sqlite"));
db.exec(`PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS shots (run TEXT,rev INTEGER,at INTEGER,event TEXT,month INTEGER,body BLOB,PRIMARY KEY(run,rev));
CREATE TABLE IF NOT EXISTS lists (id TEXT PRIMARY KEY,run TEXT,title TEXT,kind TEXT,at INTEGER,cut INTEGER);`);
const key = (s) => createHash("sha256").update(s).digest("hex").slice(0, 24);
import { milestone, preview, context } from "./milestones.js";
db.exec(
  "CREATE TABLE IF NOT EXISTS marks (run TEXT,rev INTEGER,point TEXT,PRIMARY KEY(run,rev))",
);
function indexShot(run, rev, blob) {
  const prior = db
    .prepare(
      "SELECT point FROM marks WHERE run=? AND rev<? ORDER BY rev DESC LIMIT 1",
    )
    .get(run, rev);
  const point = milestone(
    JSON.parse(gunzipSync(blob)),
    prior && JSON.parse(prior.point).state,
  );
  db.prepare("INSERT OR IGNORE INTO marks VALUES(?,?,?)").run(
    run,
    rev,
    JSON.stringify(point),
  );
}
for (const row of db
  .prepare(
    "SELECT run,rev,body FROM shots LEFT JOIN marks USING(run,rev) WHERE point IS NULL ORDER BY run,rev",
  )
  .all())
  indexShot(row.run, row.rev, row.body);
export function recorder(title, kind = "Test", source = randomUUID()) {
  if (process.env.FP_SUITE && kind === "Test") kind = process.env.FP_SUITE;
  const run = key(source);
  let serial = 0;
  return {
    run,
    record(g, event, rev = ++serial, at = Date.now(), billing = null) {
      if (!g.world && !g.pending && kind === "Campaign") return;
      const data = {
        world: g.world,
        meta: g.meta,
        rev,
        at,
        event,
        billing,
        routing: g.routing || [],
        playback: g.playback,
        pending: g.pending?.id,
      };
      const blob = gzipSync(JSON.stringify(data));
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("INSERT OR IGNORE INTO lists VALUES (?,?,?,?,?,NULL)").run(
          run,
          run,
          title,
          kind,
          at,
        );
        const inserted = db
          .prepare("INSERT OR IGNORE INTO shots VALUES (?,?,?,?,?,?)")
          .run(run, rev, at, event, g.world?.month ?? null, blob);
        if (inserted.changes) indexShot(run, rev, blob);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    save(label) {
      const cut = db
        .prepare("SELECT max(rev) AS n FROM shots WHERE run=?")
        .get(run).n;
      if (cut === null) throw Error("No campaign frames to save");
      const id = key(randomUUID());
      db.prepare("INSERT INTO lists VALUES (?,?,?,?,?,?)").run(
        id,
        run,
        label,
        "Saved",
        Date.now(),
        cut,
      );
      return { id, label, through: cut };
    },
  };
}
function snapshot(run, rev) {
  const row = db
    .prepare("SELECT body FROM shots WHERE run=? AND rev=?")
    .get(run, rev);
  if (!row) return null;
  const data = JSON.parse(gunzipSync(row.body));
  if (data.playback?.preview != null) {
    const saved = db
      .prepare("SELECT body FROM shots WHERE run=? AND rev=?")
      .get(run, data.playback.preview);
    if (saved) data.world = JSON.parse(gunzipSync(saved.body)).world;
  }
  return data;
}
function describe(run, rev) {
  const data = snapshot(run, rev);
  const prev = db
    .prepare("SELECT max(rev) AS rev FROM shots WHERE run=? AND rev<?")
    .get(run, rev);
  const prior = prev.rev == null ? null : snapshot(run, prev.rev);
  data.summary = context(data, prior);
  if (
    prior &&
    JSON.stringify(data.routing) === JSON.stringify(prior.routing) &&
    !["intro", "play"].includes(data.world?.stage)
  )
    data.routing = [];
  if (
    !["bio", "start", "investigate", "chat", "submit"].includes(data.event) &&
    !data.event.startsWith("Auto") &&
    !data.pending &&
    JSON.stringify(data.routing) === JSON.stringify(prior?.routing)
  )
    data.routing = [];
  return data;
}
export function library() {
  return db
    .prepare(
      `SELECT l.run,l.cut,l.id,l.title,l.kind,max(s.at) as updated,count(*) as frames FROM lists l JOIN shots s ON l.run=s.run AND (l.cut IS NULL OR s.rev<=l.cut) GROUP BY l.id ORDER BY updated DESC`,
    )
    .all()
    .map(({ run, cut, ...item }) => {
      const points = db
        .prepare(
          "SELECT rev,point FROM marks WHERE run=? AND rev<=? ORDER BY rev",
        )
        .all(run, cut ?? Number.MAX_SAFE_INTEGER)
        .map((row) => ({ ...JSON.parse(row.point), rev: row.rev }));
      const state = points.at(-1).state;
      const first = snapshot(run, points[0].rev),
        last = snapshot(run, points.at(-1).rev);
      const duration = Math.max(0, last.meta.months - first.meta.months);
      const dates = points.filter((p) => p.date);
      const from = dates[0]?.date,
        to = dates.at(-1)?.date;
      return {
        ...item,
        duration,
        from,
        to,
        goal: state.goal,
        mode: state.mode,
        milestones: preview(points).map((m) => ({
          ...m,
          summary: describe(run, points[m.i].rev).summary,
        })),
      };
    });
}
export function readReplay(id, index) {
  const l = db.prepare("SELECT * FROM lists WHERE id=?").get(id);
  if (!l) throw Error("Unknown replay");
  const args = [l.run, l.cut ?? Number.MAX_SAFE_INTEGER];
  if (index == null)
    return db
      .prepare(
        "SELECT rev,month,event,at FROM shots WHERE run=? AND rev<=? ORDER BY rev",
      )
      .all(...args);
  if (!Number.isSafeInteger(index) || index < 0) throw Error("Invalid frame");
  const shot = db
    .prepare(
      "SELECT rev FROM shots WHERE run=? AND rev<=? ORDER BY rev LIMIT 1 OFFSET ?",
    )
    .get(...args, index);
  if (!shot) throw Error("Missing frame");
  return describe(l.run, shot.rev);
}
export function testActions(label, game, execute) {
  const tape = recorder(label);
  return async (action, params = {}) => {
    try {
      const out = await execute(action, params);
      tape.record(game, action + (out?.verdict ? " · " + out.verdict : ""));
      return out;
    } catch (e) {
      tape.record(game, action + " blocked · " + e.message);
      throw e;
    }
  };
}
