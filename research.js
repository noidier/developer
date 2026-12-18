import { check, advance, note, history, fail, checkpoint } from "./career.js";
export async function study(g, crew, input) {
  const w = g.world,
    c = w.companies[w.work];
  check(c && c.manager && !c.closed, "Join a staffed lab first");
  const team = Object.values(w.people).filter(
    (p) => p.company === c.id && p.role === "researcher",
  );
  const sol = team.find((p) => p.specialty === "simulation"),
    ada = team.find((p) => p.specialty === "analysis");
  if (!sol || !ada)
    return fail(
      g,
      "Independent simulation and analysis specialists are required.",
    );
  const { units, count, service, interval, project } = input;
  const fit = input.action === "fit";
  const task = fit
    ? { project, observations: input.observations }
    : { units, count, service, interval, project };
  const brief = fit
    ? {
        project,
        training: task.observations.slice(0, 3),
        size: task.observations.length,
      }
    : task;
  const prior = w.papers.find(
    (p) =>
      !p.retracted &&
      p.company === c.id &&
      JSON.stringify(p.task) === JSON.stringify(task),
  );
  if (prior) return { cited: prior, elapsed: 0 };
  const latest = w.papers
    .filter(
      (p) =>
        !p.retracted &&
        p.company === c.id &&
        p.task.project === project &&
        !!p.task.observations === fit,
    )
    .at(-1);
  if (
    !fit &&
    units > 2 &&
    Math.min(sol.practice, ada.practice) < Math.ceil(Math.log2(units)) - 1
  )
    return fail(g, "The team needs more verified trials before scaling up.");
  if (!fit && units > 2 * (latest?.task.units ?? 1))
    return fail(
      g,
      "At most double the last verified configuration. Test intermediate capacity first.",
    );
  const mgr = w.people[c.manager];
  const plan = mgr
    ? await crew.ask(mgr, { kind: "plan", ...task }, history(w, mgr.id))
    : {
        data: { months: 1, cost: 100 },
        answer: "Approved a $100 one-month trial.",
      };
  check(c.cash >= 100, "Insufficient lab funds");
  c.cash -= 100;
  note(w, c.manager, plan.answer, ["me", c.manager, sol.id, ada.id]);
  const end = advance(g, plan.data.months);
  if (end || c.closed) return end || { closed: true };
  const [model, audit] = await Promise.all(
    [
      [sol, fit ? "fit" : "simulate"],
      [ada, fit ? "forecast" : "audit"],
    ].map(([p, kind]) => crew.ask(p, { kind, ...brief }, history(w, p.id))),
  );
  const matches = fit
    ? model.data.every((n, i) => n === audit.data[i])
    : model.data.length === count &&
      model.data.every(
        (t, i) =>
          t === audit.data[i] &&
          t === Math.max(i * interval, model.data[i - units] ?? 0) + service,
      );
  if (!matches)
    return fail(
      g,
      "The two independent calculations disagree. Discard the dependent proposal.",
    );
  for (const r of [model, audit]) {
    const p = w.people[r.id];
    p.practice = Math.min(12, p.practice + 1);
    note(w, r.id, r.answer, [r.id, c.manager]);
  }
  const differences = fit
    ? task.observations.map((n, i) => n - model.data[i])
    : [];
  const supported = differences.every((n) => n === 0);
  const paper = {
    supported,
    differences,
    id: w.papers.length + 1,
    month: w.month,
    company: c.id,
    task,
    dependsOn: latest?.id,
    model,
    audit,
    scope: fit
      ? "Quadratic fit to player-supplied data only. No causal inference."
      : "Deterministic timing only. No physical or commercial validation.",
  };
  w.papers.push(paper);
  note(
    w,
    c.manager,
    "Verified note " +
      paper.id +
      " · " +
      project +
      " · " +
      (supported
        ? model.answer
        : "Hypothesis falsified by held-out observations."),
    ["me", c.manager],
  );
  g.meta[w.role === "manager" ? "acumen" : "skill"]++;
  checkpoint(g);
  return paper;
}

// A scientist chooses an experiment. The harness, never the language model,
// decides whether to admit it and which operations are available.
export async function investigate(g, crew, question) {
  const w = g.world;
  check(w.work, "Join a laboratory first.");
  const p = Object.values(w.people).find(
    (p) => p.company === w.work && p.specialty === "simulation",
  );
  if (!p) return fail(g, "No simulation specialist in this team.");
  const prior = w.papers
    .filter((x) => !x.retracted && x.company === w.work)
    .slice(-6)
    .map((x) => ({
      id: x.id,
      task: x.task,
      conclusion: x.supported ? x.model.answer : "Rejected hypothesis",
    }));
  const result = await crew.ask(
    p,
    {
      kind: "design",
      question,
      prior,
      year: w.year + Math.floor(w.month / 12),
    },
    history(w, p.id),
  );
  const d = result.data;
  if (!d || !d.rationale || typeof d.rationale !== "string")
    throw Error("Inconclusive plan. Ask a specific capacity question.");
  if (d.cite && prior.some((x) => String(x.id) === String(d.cite)))
    return { cited: d.cite, reason: d.rationale, elapsed: 0 };
  if (d.decline) return { reason: d.rationale, elapsed: 0 };
  const input = { action: "study", project: question };
  for (const [key, max] of Object.entries({
    units: 64,
    count: 200,
    service: 10000,
    interval: 10000,
  })) {
    check(
      Number.isInteger(d[key]) && d[key] > 0 && d[key] <= max,
      "Invalid proposed " + key + ". Ask for bounded integer timing inputs.",
    );
    input[key] = d[key];
  }
  note(w, p.id, d.rationale, ["me", p.id, w.companies[w.work].manager]);
  const outcome = await study(g, crew, input);
  if (outcome?.task) outcome.rationale = d.rationale;
  return { designedBy: p.id, assumptions: d.rationale, outcome };
}

// Correcting source measurements invalidates downstream claims even if the
// previous arithmetic was sound. Keep the old record for inspection.
export function correct(g, id, observations) {
  const w = g.world,
    p = w.papers.find((p) => String(p.id) === id);
  check(
    p?.task.observations && !p.retracted,
    "Choose an active measurement note",
  );
  check(
    observations.length === p.task.observations.length &&
      observations.some((v, i) => v !== p.task.observations[i]),
    "Provide a changed series of the same length",
  );
  const affected = new Set([p.id]);
  for (const paper of w.papers) {
    if (affected.has(paper.dependsOn)) affected.add(paper.id);
    if (affected.has(paper.id)) {
      paper.retracted = true;
      paper.supported = false;
    }
  }
  p.correction = observations;
  const suspended = [];
  for (const c of Object.values(w.companies))
    for (const product of c.products || []) {
      if (product.ids.some((n) => affected.has(Number(n)))) {
        product.remaining = 0;
        product.withdrawn = true;
        suspended.push(product.name);
      }
    }
  for (const claim of w.claims || [])
    if (claim.ids.some((n) => affected.has(Number(n)))) claim.withdrawn = true;
  note(
    w,
    "server",
    "Measurement correction. Withdrawn notes " +
      [...affected].join(", ") +
      ". Re-test before relying on these findings.",
  );
  checkpoint(g);
  return { withdrawn: [...affected], suspended };
}
