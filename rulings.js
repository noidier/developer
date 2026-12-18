import { randomUUID } from "node:crypto";
import { readFileSync, appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fail, check, note } from "./career.js";
import { act } from "./game.js";

export function handleSplit(g, input, record, owner) {
  const reason = "No unanimous vote after three rounds.";
  if (owner) {
    g.pending = { id: randomUUID().slice(0, 12), input, record };
    return { pending: g.pending, reason };
  }
  const response = g.save
    ? fail(g, reason)
    : { reason, restored: "Last accepted character step" };
  if (g.world)
    note(g.world, "server", reason + " Restored " + response.restored + ".");
  return { ...response, rounds: 3 };
}
export async function decideCase(g, crew, args, owner) {
  const pending = g.pending;
  check(
    owner && pending?.id === args.id,
    "Only the owner can decide this pending case",
  );
  check(
    ["allow", "reject"].includes(args.decision) && args.reason?.trim(),
    "Provide a decision and reason.",
  );
  const pass = args.decision === "allow";
  const vote = { pass, reject: !pass, reason: args.reason };
  let calls = 0;
  const resolve = () => {
    check(++calls === 1, "Ruling can only be used once");
    return vote;
  };
  const result = await act(g, crew, pending.input, resolve, resolve);
  check(calls === 1, "This case is stale");
  delete g.pending;
  const ruling = {
    id: args.id,
    date: new Date().toISOString(),
    action: pending.input.action,
    subject: pending.input.text || pending.input.goal || pending.input.company,
    decision: args.decision,
    reason: args.reason,
  };
  return { result, ruling };
}
export function logRuling(root, ruling) {
  const path = join(root, "RULINGS.md");
  const file = existsSync(path) ? readFileSync(path, "utf8") : "";
  if (file.includes("## " + ruling.id + " ·")) return;
  const oneLine = (s) =>
    String(s || "")
      .replace(/[\r\n]+/g, " ")
      .replaceAll("<", "&lt;");
  appendFileSync(
    path,
    (file ? "" : "# Owner rulings\n") +
      "\n## " +
      ruling.id +
      " · " +
      ruling.date +
      "\n\n**" +
      ruling.decision.toUpperCase() +
      "** · " +
      ruling.action +
      "\n\n" +
      oneLine(ruling.subject) +
      "\n\n" +
      oneLine(ruling.reason) +
      "\n",
  );
}
