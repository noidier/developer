import { DatabaseSync } from "node:sqlite";
import { readdirSync, statSync, lstatSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { recorder } from "./replay.js";
import { audit } from "./audit.js";
const names = {
  clock: "Clock & controls",
  observer: "Browser sync",
  review: "MCP review",
  test: "MCP career",
  playback: "Dev playback",
  sync: "Save checks",
};
let runs = 0,
  frames = 0;
for (const name of readdirSync(tmpdir())) {
  const match = name.match(
    /^fp-(clock|observer|review|test|playback|sync)-[a-zA-Z0-9]{6}$/,
  );
  if (!match) continue;
  const dir = join(tmpdir(), name),
    file = join(dir, "world.sqlite");
  let db;
  try {
    if (
      !lstatSync(dir).isDirectory() ||
      !lstatSync(file).isFile() ||
      statSync(file).uid !== process.getuid()
    )
      continue;
    db = new DatabaseSync(file, { readOnly: true });
    const current = db.prepare("SELECT rev,data FROM game WHERE id=1").get();
    if (!current) continue;
    const when = Math.round(statSync(file).mtimeMs);
    const tape = recorder(
      names[match[1]] + " · partial " + name.slice(-6),
      "Recovered",
      name,
    );
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name);
    let count = 0;
    function add(data, rev, hash) {
      if (hash && hash !== createHash("sha256").update(data).digest("hex"))
        return;
      const g = JSON.parse(data);
      if (!g.world?.config || !g.meta || !Array.isArray(g.world.messages))
        return;
      audit(g);
      tape.record(g, "Recovered snapshot · revision " + rev, rev, when);
      count++;
    }
    if (tables.includes("frames"))
      for (const r of db.prepare("SELECT * FROM frames ORDER BY rev").all())
        add(
          gunzipSync(r.data, { maxOutputLength: 10_000_000 }).toString(),
          r.rev,
          r.digest,
        );
    const hash = tables.includes("review")
      ? db.prepare("SELECT hash FROM review WHERE id=1").get()?.hash
      : null;
    add(current.data, current.rev, hash);
    if (count) {
      runs++;
      frames += count;
    }
  } catch {
  } finally {
    db?.close();
  }
}
console.log({ runs, frames });
