import { randomUUID } from "node:crypto";
// Only the server may use a result to change the world. The routing decision
// itself uses no model. Do not let one voter see the other's reply.
export const remote = process.env.FP_PROVIDER === "openrouter";
const defaults = remote
  ? "openai/gpt-4.1-mini,google/gemini-3-flash-preview"
  : "qwen2.5:1.5b,llama3.2:1b";
export const voters = [
  ...new Set(
    (process.env.FP_VOTERS ?? defaults)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
export const referee =
  process.env.FP_MODEL || (remote ? "openai/gpt-5.4" : "qwen2.5:7b");
function canonical(x) {
  if (Array.isArray(x)) return x.map(canonical);
  if (x && typeof x === "object")
    return Object.fromEntries(
      Object.keys(x)
        .sort()
        .map((k) => [k, canonical(x[k])]),
    );
  return x;
}
const hasText = (x) => typeof x === "string" && x.trim().length > 0;
const integer = (x) => Number.isSafeInteger(x) && x > 0;
export function opinion(kind, r, ctx) {
  if (!r || r.abstain || r.uncertain) return null;
  switch (kind) {
    case "referee":
      return typeof r.pass === "boolean" && hasText(r.reason)
        ? String(r.pass)
        : null;
    case "biography":
      if (r.issue === "none") return "accept";
      if (
        ["impossible", "contradiction", "unearned_power"].includes(r.issue) &&
        hasText(r.reason) &&
        hasText(r.quote) &&
        ctx.line.includes(r.quote)
      )
        return r.issue + ":" + r.quote;
      return null;
    case "select":
      return Array.isArray(r.ids) &&
        new Set(r.ids).size === 2 &&
        r.ids.length === 2 &&
        r.ids.every((x) => x === "me" || ctx.ids.includes(x)) &&
        hasText(r.reason)
        ? [...r.ids].sort().join(",")
        : null;
    case "design":
      if (!hasText(r.rationale)) return null;
      if (r.decline === true) return "decline";
      if (r.cite)
        return ctx.prior.some((x) => String(x.id) === String(r.cite))
          ? "cite:" + r.cite
          : null;
      return [r.units, r.count, r.interval, r.service].every(integer)
        ? [r.units, r.count, r.interval, r.service].join(",")
        : null;
    case "route":
      if (
        !ctx.commands.some(([name]) => name === r.name) ||
        !r.args ||
        typeof r.args !== "object" ||
        Array.isArray(r.args)
      )
        return null;
      return JSON.stringify(canonical([r.name, r.args]));
    case "setup":
      return hasText(r.goal) &&
        integer(r.target) &&
        integer(r.years) &&
        ["easy", "hard", "standard"].includes(r.mode)
        ? JSON.stringify([r.goal, r.target, r.years, r.mode])
        : null;
    case "dialogue":
      return hasText(r) ? r.trim().replace(/\s+/g, " ") : null;
    default:
      throw Error("Unknown Pi task " + kind);
  }
}
let onDecision = () => {};
export function observeRoutes(listener) {
  onDecision = listener;
}
export async function routeQuery({
  kind,
  context,
  ask,
  compare,
  panel = voters,
  senior = referee,
}) {
  if (panel.length < 2 || new Set([...panel, senior]).size !== panel.length + 1)
    throw Error(
      "Configure two or more distinct voting models and a separate referee.",
    );
  const votes = await Promise.all(
    panel.map(async (model) => {
      try {
        const answer = await ask(model);
        return { model, answer, key: opinion(kind, answer, context) };
      } catch {
        return { model, key: null };
      }
    }),
  );
  const missing = votes.some((v) => v.key === null);
  let split = new Set(votes.map((v) => v.key)).size > 1;
  // Free text is rarely identical. Both independent readers must certify
  // equivalence, with opposite orderings to reduce position bias.
  if (kind === "dialogue" && split && !missing && compare) {
    const replies = votes.map((v) => v.answer);
    const readings = await Promise.allSettled(
      panel.map((id, i) =>
        compare(id, i % 2 ? [...replies].reverse() : replies),
      ),
    );
    split = !readings.every(
      (r) => r.status === "fulfilled" && r.value?.equivalent === true,
    );
  }
  const reason = missing ? "incomplete" : split ? "disagreement" : "agreement";
  const receipt = {
    kind,
    panel,
    reason,
    escalated: missing || split,
    selected: missing || split ? senior : panel[0],
  };
  if (!receipt.escalated) {
    onDecision(receipt);
    return votes[0].answer;
  }
  // An independent re-evaluation avoids anchoring the judge on a bad vote.
  const result = await ask(senior);
  const flag = {
    ...receipt,
    id: randomUUID().slice(0, 12),
    preview: String(
      typeof result === "string" ? result : JSON.stringify(result),
    ).slice(0, 700),
  };
  onDecision(flag);
  if (opinion(kind, result, context) === null)
    throw Error(
      "Pi review unresolved for " +
        kind +
        ". No action committed. Flag " +
        flag.id +
        " in /reviews. Clarify the request and retry.",
    );
  return result;
}
export function reportRoute(receipt) {
  onDecision(receipt);
}
