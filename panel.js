import { randomUUID } from "node:crypto";
import { voters, referee, reportRoute } from "./router.js";

export class Deadlock extends Error {
  constructor(record) {
    super("No unanimous ruling after three rounds");
    this.record = record;
  }
}
export function groundedObjection(line, quote, reason) {
  return (
    typeof quote === "string" &&
    !!quote.trim() &&
    line.includes(quote) &&
    !/unlikely|unusual|improbable|recent grad|assuming|might|probably|typically|usually/i.test(
      reason,
    )
  );
}
const roles = {
  defendant:
    "Present the strongest evidence for allowing the proposal. Acknowledge any real limitation.",
  accuser:
    "Look for a concrete contradiction or missing prerequisite. Never invent objections.",
  balancer:
    "Weigh both sides against the stated rule and identify which evidence matters most.",
};
export async function deliberate({
  kind,
  context,
  ask,
  panel = voters,
  senior = referee,
  report = reportRoute,
}) {
  if (panel.length < 2 || new Set([...panel, senior]).size !== panel.length + 1)
    throw Error("Invalid review panel");
  const seats = panel.map((model, i) => ({ role: "voter " + (i + 1), model }));
  const record = { kind, rounds: [], opening: [] };
  async function run(seat, phase, opinions, previous) {
    const purpose =
      phase === "case"
        ? roles[seat.role]
        : phase === "opening"
          ? "Give an independent opinion."
          : "Read every opinion. Vote on the evidence regardless of your original role. " +
            (previous
              ? "Respond to your own prior opinion and the opposing argument. Explain what changed or why you stand by your vote."
              : "Explain which argument matters most.");
    const input = {
      evidence: context,
      role: seat.role,
      purpose,
      opinions,
      previous,
    };
    let answer;
    try {
      answer = await ask(seat.model, input);
    } catch (e) {
      if (
        seat.model === senior ||
        e.name === "Insufficient" ||
        e.name === "AbortError"
      )
        throw e;
      answer = { pass: null, reason: "No usable response" };
    }
    if (seat.model === senior)
      report({
        kind,
        panel,
        selected: senior,
        escalated: true,
        reason: "disagreement",
        id: randomUUID().slice(0, 12),
        preview: JSON.stringify(answer).slice(0, 700),
      });
    const valid =
      typeof answer?.pass === "boolean" &&
      typeof answer.reason === "string" &&
      answer.reason.trim().length > 0;
    const result = {
      ...seat,
      pass: valid ? answer.pass : null,
      reason: valid ? answer.reason.slice(0, 350) : "No usable vote",
    };
    if (typeof answer?.question === "string")
      result.question = answer.question.slice(0, 200);
    if (typeof answer?.quote === "string")
      result.quote = answer.quote.slice(0, 700);
    if (
      kind === "biography" &&
      result.pass === false &&
      !groundedObjection(context.line, result.quote, result.reason)
    ) {
      result.pass = null;
      result.reason =
        "Objection lacks a direct, grounded contradiction. Recheck the player’s exact words.";
    }
    return result;
  }
  const initial = await Promise.all(seats.map((s) => run(s, "opening", [])));
  seats.push(
    ...Object.keys(roles).map((role, i) => ({
      role,
      model: panel[i % panel.length],
    })),
  );
  const cases = await Promise.all(
    seats.slice(panel.length).map((s) => run(s, "case", initial)),
  );
  record.opening = [...initial, ...cases];
  let opinions = record.opening;
  const unanimous = (rows) =>
    rows.length > 0 &&
    rows[0].pass !== null &&
    rows.every((r) => r.pass === rows[0].pass);
  for (let round = 1; round <= 3; round++) {
    if (!unanimous(opinions) && !seats.some((s) => s.role === "senior")) {
      const extra = { model: senior, role: "senior" };
      seats.push(extra);
      const view = await run(extra, "opening", opinions);
      record.senior = view;
      opinions = [...opinions, view];
    }
    const votes = await Promise.all(
      seats.map((s) =>
        run(
          s,
          "vote",
          opinions,
          round > 1 ? opinions.find((o) => o.role === s.role) : undefined,
        ),
      ),
    );
    record.rounds.push(votes);
    if (unanimous(votes)) {
      report({
        kind,
        panel,
        escalated: false,
        reason: "unanimous",
        round,
        seats: votes.length,
        selected: "panel",
      });
      return {
        ...votes[0],
        question: votes.find((x) => x.question?.endsWith("?"))?.question,
        record,
      };
    }
    opinions = votes;
  }
  throw new Deadlock(record);
}
