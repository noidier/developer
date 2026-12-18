import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { check } from "./career.js";
const dir =
  process.env.FP_DATA || join(import.meta.dirname, "../.data/first-principles");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "world.sqlite"));
db.exec(
  "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS tokens (id INTEGER PRIMARY KEY, remaining INTEGER, spent INTEGER); INSERT OR IGNORE INTO tokens VALUES (1,0,0)",
);
export function balance() {
  return db.prepare("SELECT remaining,spent FROM tokens WHERE id=1").get();
}
export function allocate(amount) {
  check(
    Number.isSafeInteger(amount) && amount >= 0 && amount <= 100000000,
    "Set an Auto allowance between 0 and 100000000 tokens",
  );
  db.prepare("UPDATE tokens SET remaining=? WHERE id=1").run(amount);
  return balance();
}
export class Insufficient extends Error {
  constructor(n) {
    super(
      "Auto paused. Reserve at least " +
        n +
        " available tokens for the next request.",
    );
    this.name = "Insufficient";
  }
}
export function reserve(n) {
  check(Number.isSafeInteger(n) && n > 0, "Invalid token estimate");
  if (
    !db
      .prepare(
        "UPDATE tokens SET remaining=remaining-?,spent=spent+? WHERE id=1 AND remaining>=?",
      )
      .run(n, n, n).changes
  )
    throw new Insufficient(n);
  let settled = false;
  return (used) => {
    if (settled || !Number.isSafeInteger(used) || used < 1) return;
    settled = true;
    db.prepare(
      "UPDATE tokens SET remaining=max(0,remaining+?),spent=spent-? WHERE id=1",
    ).run(n - used, n - used);
  };
}
import { randomUUID } from "node:crypto";
db.exec(
  "CREATE TABLE IF NOT EXISTS usage_log (id TEXT PRIMARY KEY, generation TEXT UNIQUE, model TEXT, automatic INTEGER, cost REAL, tokens INTEGER, created INTEGER)",
);
db.exec(
  "CREATE TABLE IF NOT EXISTS turn_calls (request TEXT PRIMARY KEY,turn TEXT); CREATE TABLE IF NOT EXISTS completed (turn TEXT PRIMARY KEY)",
);
export function completeTurn(id) {
  db.prepare("INSERT OR IGNORE INTO completed VALUES (?)").run(id);
}
export function billing() {
  const avg = db
    .prepare(
      "SELECT avg(total) AS mean,count(*) AS samples FROM (SELECT sum(cost) total FROM usage_log JOIN turn_calls ON request=usage_log.id JOIN completed USING(turn) GROUP BY turn HAVING count(cost)=count(*))",
    )
    .get();
  const row = db
    .prepare(
      "SELECT sum(cost) AS usd, count(cost) AS confirmed,count(*)-count(cost) AS pending,sum(tokens) AS tokens FROM usage_log",
    )
    .get();
  return { ...row, ...balance(), ...avg };
}
export function receipt(model, automatic, turn) {
  const id = randomUUID();
  db.prepare(
    "INSERT INTO usage_log(id,model,automatic,created) VALUES(?,?,?,?)",
  ).run(id, model, Number(automatic), Date.now());
  if (turn) db.prepare("INSERT INTO turn_calls VALUES (?,?)").run(id, turn);
  let generation;
  return (chunk) => {
    if (!generation && chunk?.id) {
      generation = chunk.id;
      db.prepare("UPDATE usage_log SET generation=? WHERE id=?").run(
        generation,
        id,
      );
    }
    const usage = chunk?.usage;
    if (usage) recordCharge(id, usage.cost, usage.total_tokens);
  };
}
function recordCharge(id, cost, tokens) {
  const usd =
    typeof cost === "number" && Number.isFinite(cost) && cost >= 0
      ? cost
      : null;
  const used = Number.isSafeInteger(tokens) && tokens >= 0 ? tokens : null;
  db.prepare(
    "UPDATE usage_log SET cost=coalesce(cost,?), tokens=coalesce(tokens,?) WHERE id=?",
  ).run(usd, used, id);
}
export async function reconcile(getGeneration) {
  const rows = db
    .prepare(
      "SELECT id,generation FROM usage_log WHERE generation IS NOT NULL AND cost IS NULL AND created<? ORDER BY created DESC LIMIT 5",
    )
    .all(Date.now() - 15000);
  for (const r of rows) {
    const data = await getGeneration(r.generation);
    if (data?.id === r.generation) recordCharge(r.id, data.total_cost, null);
  }
}
