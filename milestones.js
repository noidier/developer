function summary(frame) {
  const w = frame.world;
  if (!w) return { pending: frame.pending };
  return {
    month: w.month,
    year: w.year,
    goal: w.config.goal,
    mode: w.config.mode,
    stage: w.stage,
    work: w.work,
    role: w.role,
    papers: w.papers.length,
    pending: frame.pending,
    cash: w.cash,
    run: frame.meta.runs,
  };
}
export function milestone(frame, prior) {
  const state = summary(frame),
    w = frame.world,
    event = frame.event;
  let title = event,
    weight = 1;
  const mark = (text, n = 4) => {
    title = text;
    weight = n;
  };
  const labels = {
    launch: "Launched product",
    hire: "Hired employee",
    promote: "Promoted",
    liquidate: "Liquidated company",
    found: "Founded company",
    quit: "Resigned",
    correct: "Corrected evidence",
    fire: "Dismissed employee",
    provoke: "Fired",
    invite: "Invited colleague",
    shortlist: "Shortlisted candidates",
    train: "Trained staff",
  };
  if (frame.pending) mark("Ruling needed", 6);
  else if (!w) mark(event, /^(FAIL|SKIP)/.test(event) ? 8 : 1);
  else if (state.stage === "won" && prior?.stage !== "won")
    mark("Goal reached", 9);
  else if (prior?.pending) mark("Ruling resolved", 6);
  else if (!prior || prior.run !== state.run)
    mark(
      state.stage === "intro"
        ? "Begin"
        : state.stage === "play"
          ? "At work"
          : state.stage,
    );
  else if (state.month < prior.month)
    mark("Rewound " + (prior.month - state.month) + " mo", 8);
  else if (event.includes(" blocked"))
    mark(event.split(" blocked")[0] + " blocked", 3);
  else if (labels[event])
    mark(
      labels[event],
      ["launch", "found", "correct", "liquidate"].includes(event) ? 6 : 4,
    );
  else if (state.papers > prior.papers) mark("Research #" + state.papers, 5);
  else if (state.work && state.work !== prior.work)
    mark("Joined " + w.companies[state.work].name, 5);
  else if (state.stage !== prior.stage) mark(state.stage, 2);
  else if (state.month !== prior.month)
    mark("+" + (state.month - prior.month) + " mo · $" + state.cash, 2);
  else if (event.startsWith("Recovered"))
    mark("Rev " + frame.rev + " · " + state.stage, 1);
  const date = w
    ? String(w.year + Math.floor(w.month / 12)) +
      " / " +
      String((w.month % 12) + 1).padStart(2, "0")
    : "";
  return { state, date, title: title.slice(0, 80), weight };
}
export function preview(points) {
  const candidates = points.map((p, i) => ({
    ...p,
    i,
    score: i === 0 || i === points.length - 1 ? 100 : p.weight,
  }));
  return candidates
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, 5)
    .sort((a, b) => a.i - b.i)
    .map(({ date, title, i }) => ({ date, title, i }));
}

const money = (n) => "$" + n.toLocaleString("en-US");
const months = (n) => n + (n === 1 ? " month" : " months");
export function context(frame, previous) {
  const { world: w, event: e, rev, meta } = frame,
    old = previous?.world;
  if (frame.pending)
    return "Three rounds ended without agreement. The proposed action is on hold for an owner ruling.";
  if (!w) {
    const match = e.match(/^(PASS|FAIL|SKIP) · (.*)/);
    if (match)
      return (
        "Check " +
        rev +
        " " +
        { PASS: "passed", FAIL: "failed", SKIP: "was skipped" }[match[1]] +
        ". It covers " +
        match[2].replace(/[.!?]+$/, "") +
        "."
      );
    return (
      "The suite finished with " +
      e +
      ". Each preceding frame records one check."
    );
  }
  const companies = Object.values(w.companies),
    company = companies.find((c) => c.owned),
    lab = w.companies[w.work];
  const product = companies.flatMap((c) => c.products || []).at(-1);
  const paper = w.papers.at(-1),
    delta = w.month - (old?.month ?? 0);
  const funds = "Personal savings stand at " + money(w.cash) + ".";
  const start =
    "The " +
    w.config.mode +
    " campaign starts in " +
    w.year +
    " and targets " +
    w.config.target +
    ".";
  if (previous?.pending)
    return (
      "The owner resolved the split vote and the campaign can proceed. " + start
    );
  if (e === "skip-back")
    return (
      "The player previewed revision " +
      frame.playback?.preview +
      " without committing a rewind. The live clock stayed paused during inspection."
    );
  if (e === "return")
    return (
      "The player left the preview and returned to month " +
      w.month +
      ". The saved career and finances remained intact."
    );
  if (e.includes(" blocked"))
    return (
      "The rules blocked the attempt to " +
      e.split(" blocked")[0] +
      ". The previous state remains in effect at month " +
      w.month +
      "."
    );
  if (w.stage === "won" && old?.stage !== "won")
    return (
      "The final claim passed review against the recorded evidence. The campaign reached its goal after " +
      months(meta.months) +
      " across timelines."
    );
  if (
    !old ||
    old.config.goal !== w.config.goal ||
    previous.meta.runs !== meta.runs
  ) {
    if (lab)
      return (
        "The recording opens with a " +
        w.role +
        " at " +
        lab.name +
        ". The employer has " +
        money(lab.cash) +
        " available in month " +
        w.month +
        "."
      );
    if (w.stage === "intro")
      return (
        "The " +
        w.config.mode +
        " run opens in " +
        w.year +
        " with the goal “" +
        w.config.goal.replace(/[.!?]+$/, "") +
        "”. The " +
        w.config.target +
        " deadline allows " +
        (w.config.target - w.year - w.config.years) +
        " years beyond the original plan."
      );
    return (
      "The first available snapshot shows the " +
      w.stage +
      " stage of a " +
      w.config.mode +
      " run. The target year is " +
      w.config.target +
      "."
    );
  }
  if (delta < 0) {
    const cause =
      {
        undo: "Undo reversed the last turn",
        rewind: "The player rewound the simulation",
        "fast-rewind": "Fast rewind took the player back",
      }[e] ||
      (e.includes("lack depth")
        ? "The failed depth check rolled the timeline back"
        : "The timeline moved back");
    const result =
      e === "undo"
        ? "Savings returned to " + money(w.cash) + "."
        : e === "fast-rewind"
          ? "The career retains " +
            meta.skill +
            " skill points across timelines."
          : e === "rewind"
            ? "The restored notebook contains " +
              w.papers.length +
              (w.papers.length === 1
                ? " research entry."
                : " research entries.")
            : company
              ? company.name +
                " returned to " +
                money(company.cash) +
                " in company funds."
              : "The lifetime clock still records " + months(meta.months) + ".";
    return cause + " by " + months(-delta) + ". " + result;
  }
  if (e.includes("reset") || (e === "bio" && w.stage === "intro"))
    return "The background check reset this character. The player must supply a fresh introduction before the career can begin.";
  if (w.stage === "experience" && w.bio?.length === 1)
    return "The introduction cleared the first background check. The next question asks how the character gained practical experience.";
  if (w.stage === "test")
    return "The character recorded a practical task as the second biography entry. The next step asks how they checked their work.";
  if (w.stage === "conclusion")
    return "The third answer records how the character tested a fix. The final review waits for a junior role and a limitation.";
  if (e === "found" && company) {
    const c = companies.find((c) => c.owned && !old.companies[c.id]) || company;
    return (
      "The player founded " +
      c.name +
      " with " +
      money(c.cash) +
      " in capital. " +
      (c.partner ? "A partner joined the business at launch." : funds)
    );
  }
  if (e === "launch" && product)
    return (
      "The company released " +
      product.name +
      " with " +
      months(product.remaining) +
      " of sales scheduled. Each active month brings in " +
      money(product.monthly) +
      " before payroll."
    );
  if (e === "correct")
    return (
      "The correction left " +
      w.papers.filter((p) => p.retracted).length +
      " research notes withdrawn. " +
      (product?.withdrawn
        ? product.name +
          " stopped earning revenue when its evidence was withdrawn."
        : funds)
    );
  if (e === "liquidate")
    return "The player liquidated the company and left its payroll. " + funds;
  if (lab && w.work !== old.work)
    return (
      "The player joined " +
      lab.name +
      " as a " +
      w.role +
      ". " +
      (lab.owned
        ? "The business has " + money(lab.cash) + " available for operations."
        : "The new position pays " + money(w.salary) + " per month.")
    );
  if (w.papers.length > old.papers.length && paper.task.units)
    return (
      "The team tested " +
      paper.task.count +
      " jobs on " +
      (paper.task.units === 1
        ? "one machine"
        : paper.task.units + " machines") +
      ". The last job finished at tick " +
      paper.model.data.at(-1) +
      "."
    );
  if (w.papers.length > old.papers.length)
    return (
      "Research note " +
      paper.id +
      " " +
      (paper.supported
        ? "passed its evidence check"
        : "recorded a falsified hypothesis") +
      ". The notebook now contains " +
      w.papers.length +
      (w.papers.length === 1 ? " entry" : " entries") +
      " at skill level " +
      meta.skill +
      "."
    );
  if (
    product &&
    product.remaining === 0 &&
    delta > 0 &&
    old.companies[company?.id]?.products?.at(-1)?.remaining > 0
  )
    return (
      "The sales period for " +
      product.name +
      " ended after the last monthly payment. " +
      company.name +
      " finished with " +
      money(company.cash) +
      " after payroll."
    );
  if (delta > 0)
    return "The simulation advanced by " + months(delta) + ". " + funds;
  if (e === "chat")
    return "A conversation was recorded in the employee threads. The exchange took no additional simulation time.";
  if (e === "pause" || (frame.playback?.paused && !previous.playback?.paused))
    return (
      "The simulation paused in month " +
      w.month +
      ". " +
      (frame.billing
        ? "The recorded allowance has " +
          frame.billing.remaining +
          " Auto tokens left."
        : "No further turn runs while paused.")
    );
  if (e === "resume")
    return (
      "The simulation resumed at month " +
      w.month +
      ". The next turn still requires the normal validation checks."
    );
  if (e.startsWith("Recovered"))
    return (
      "Revision " +
      rev +
      " preserves the " +
      w.stage +
      " stage in month " +
      w.month +
      ". This partial recording contains " +
      w.papers.length +
      " research notes at this point."
    );
  return (
    "The recording reached revision " +
    rev +
    " in month " +
    w.month +
    ". The character has " +
    meta.skill +
    " skill and " +
    money(w.cash) +
    " in personal savings."
  );
}
