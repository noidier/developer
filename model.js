import { generate } from "./pi.js";
export { generate };
export function speak(job) {
  if (job.task.kind === "select")
    return generate(
      'You are a manager hiring for a junior apprenticeship. Pick exactly two distinct candidate IDs for interviews from the options provided. Prioritise novice applicants with practical tests and room to learn. Use the literal ID me for the player. Return JSON {"ids":["id","id"],"reason":"one short reason"}.',
      job.task,
      true,
      job.task.kind,
    );

  if (job.task.kind === "design")
    return generate(
      'You are a simulation scientist. Design one deterministic queue experiment for the question. Return JSON with integer fields {"units":1,"count":10,"interval":2,"service":3,"rationale":"explain assumptions"}. Units = parallel workers, count = jobs, interval = arrival spacing, service = duration per job. Use at most two units initially unless explicitly requested. If a previous note answers the question, return {"cite":number,"rationale":"why"}. If a queue cannot answer, return {"decline":true,"rationale":"why"}. No invented empirical observations.',
      job.task,
      true,
      job.task.kind,
    );

  return generate(
    "Roleplay the named employee in a research career game, speaking to the player. Answer the task in 1–3 short sentences, first person. Be specific about your own experience, uncertainties, and needed tests. Managers only coordinate and budget. Never claim an action or finding that is not recorded.",
    job,
  );
}
import { deliberate } from "./panel.js";
import { infer } from "./pi.js";
import { memory } from "./memory.js";
export async function validate(kind, context) {
  const rule =
    kind === "biography"
      ? "Decide whether the single line of background is possible for a junior applicant. Ordinary education and up to a few years of practical experience are plausible. Allow incomplete details. Only reject a provable impossibility, contradiction or extraordinary unearned ability."
      : context.rule;
  const guidance = memory.read(kind);
  return deliberate({
    kind,
    context,
    ask: async (id, input) => {
      const { purpose, role, evidence, opinions, previous } = input;
      const instruction = [
        "You are " + role + ". " + purpose,
        rule,
        kind === "biography"
          ? "The only claim under review is: " + JSON.stringify(context.line)
          : "",

        "Vote ALLOW when the evidence satisfies the rule. Vote REJECT for a specific violation of the rule. Give a short reason.",
        kind === "biography"
          ? "Quote the exact claim and ask what the applicant learned from their work."
          : "Leave quote and question empty.",
        "Past preferences are advisory only: " + JSON.stringify(guidance),
      ].join(" ");
      const summary = (r) => ({
        speaker: r.role,
        argument: r.reason,
        position: r.pass === null ? "uncertain" : r.pass ? "allow" : "reject",
      });
      const reply = await infer(
        id,
        instruction,
        {
          opinions: opinions.map(summary),
          myPriorOpinion: previous && summary(previous),
          evidence,
        },
        "ballot",
      );
      if (!["ALLOW", "REJECT"].includes(reply.decision))
        throw Error("Malformed ballot");
      return { ...reply, pass: reply.decision === "ALLOW" };
    },
  });
}
export async function judge(context) {
  const r = await validate("biography", context);
  return { reject: !r.pass, reason: r.reason, question: r.question };
}
export function review(context) {
  return validate("referee", context);
}
