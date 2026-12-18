export function check(ok, message) {
  if (!ok) throw Error(message);
}
export const fresh = () => ({
  meta: { months: 0, skill: 0, acumen: 0, runs: 0 },
  world: null,
  save: null,
});
export function start(g, config) {
  const { target, years, mode, goal } = config;
  const year = target - years - Math.ceil(years * 0.2);
  check(year > 0, "Start year must be positive");
  g.meta.runs++;
  g.save = null;
  const longevity = Math.max(-10, Math.min(40, Math.floor((year - 1970) / 10)));
  g.world = {
    config: { target, years, mode, goal },
    year,
    month: 0,
    retire: 65 + longevity,
    death: 82 + longevity,
    age: 20,
    stage: "intro",
    cash: 0,
    companies: {},
    people: {},
    messages: [],
    papers: [],
    work: null,
    role: null,
    room: null,
    career: [],
    serial: 0,
    checkpoint: 0,
  };
  return {
    year,
    warning:
      years < 3 || years > 60 + longevity
        ? "Unusual schedule. You may run out of working years."
        : null,
    next: "Write one introductory line about your background.",
  };
}
export function note(w, who, text, threads = ["me"]) {
  w.messages.push({
    month: w.month,
    who,
    text,
    threads: [...new Set(threads)],
  });
}
export const history = (w, id) =>
  w.messages.filter((m) => m.threads.includes(id));
export function checkpoint(g) {
  g.world.checkpoint++;
  g.save = structuredClone(g.world);
}
export function fail(g, reason) {
  check(g.save, "No quicksave");
  const lost = g.world.month - g.save.month;
  g.world = structuredClone(g.save);
  return {
    verdict: "You lack depth",
    reason,
    restored: g.world.checkpoint,
    monthsReverted: lost,
    totalMonths: g.meta.months,
  };
}
export function leave(w) {
  const company = w.companies[w.work];
  if (company?.manager === "me") company.manager = null;
  w.career.push({ month: w.month, left: w.work, role: w.role });
  w.work = w.role = null;
  w.room = null;
}
export function advance(g, n) {
  let w = g.world;
  check(Number.isInteger(n) && n >= 1 && n <= 120, "Advance 1–120 months");
  for (let i = 0; i < n; i++) {
    for (const c of Object.values(w.companies)) {
      if (!c.owned) continue;
      for (const product of c.products || [])
        if (product.remaining > 0) {
          c.cash += product.monthly;
          product.remaining--;
        }
      const due = Object.values(w.people)
        .filter((p) => p.company === c.id)
        .reduce((sum, p) => sum + p.pay, 0);
      if (c.cash < due) {
        if (w.work === c.id) leave(w);
        c.owned = false;
        c.closed = true;
        c.manager = null;
        for (const employee of Object.values(w.people))
          if (employee.company === c.id) employee.company = null;
        w.room = null;
        note(w, "server", c.name + " closed. Payroll exceeded reserves.");
        continue;
      }
      c.cash -= due;
    }
    if (w.work && !w.companies[w.work].owned) w.cash += w.salary;
    w.month++;
    g.meta.months++;
    const age = w.age + Math.floor(w.month / 12);
    if (
      w.year + Math.floor(w.month / 12) >= w.config.target ||
      age >= w.death
    ) {
      const reason = age >= w.death ? "Death" : "Target year reached";
      const next = start(g, w.config);
      return { restart: reason, ...next };
    }
    if (age >= w.retire && !w.retired) {
      w.retired = true;
      if (w.work) leave(w);
      note(
        w,
        "server",
        "Retired. You can sell holdings or advance to succession.",
      );
      return { retired: true };
    }
  }
  return null;
}
const fields = {
  robotics: /robot|motor|machine|mechanic|sensor|electr|control|repair/i,
  mathematics: /math|proof|number|algebra|calcul/i,
  computing: /code|programm|comput|software|simulat|logic|game|model/i,
  physics: /light|optic|quantum|physic|experiment|laser/i,
};
function invalid(text, w) {
  return (
    text.length < 12 ||
    /[\r\n]/.test(text) ||
    /omniscient|invincible|master of all|unlimited|every skill|millionaire|billionaire|won the nobel/i.test(
      text,
    ) ||
    [...text.matchAll(/\b(\d{4})\b/g)].some((m) => Number(m[1]) > w.year)
  );
}
export async function biography(g, line, judge) {
  const w = g.world,
    stage = w.stage;
  check(
    ["intro", "experience", "test", "conclusion"].includes(stage),
    "Character already created",
  );
  const reset = (reason) => {
    start(g, w.config);
    g.meta.runs--;
    return { reset: true, reason, next: "Write a new introduction." };
  };
  if (invalid(line, w))
    return reset(
      "Use one plausible line with no future claims or unsupported privileges.",
    );
  const prior = (w.bio ??= []);
  if (stage === "intro") {
    const review = await judge?.({ year: w.year, age: w.age, line });
    if (review?.reject) return reset(review.reason);
    w.field =
      Object.keys(fields).find((k) => fields[k].test(line)) || "general";
    w.stage = "experience";
    prior.push(line);
    return {
      next:
        review?.question ||
        "What modest " +
          w.field +
          " task did you practise, with which tool and whose guidance?",
    };
  }
  if (stage === "experience") {
    prior.push(line);
    w.stage = "test";
    return {
      next:
        "What went wrong when you tried “" +
        line.slice(0, 90) +
        "”, and how did you check your fix?",
    };
  }
  if (stage === "test") {
    prior.push(line);
    w.stage = "conclusion";
    return {
      next: "Conclude in one line. Describe the junior role this experience supports and one limitation.",
    };
  }
  const review = await judge?.({ year: w.year, age: w.age, prior, line });
  if (review?.reject) return reset(review.reason);
  if (
    /expert|chief|professor|doctorate|mastered|founder|CEO|senior|PhD/i.test(
      line,
    ) ||
    Object.entries(fields).some(
      ([k, re]) => re.test(line) && !re.test(prior.join(" ")) && k !== w.field,
    )
  )
    return reset("The conclusion exceeds your demonstrated background.");
  prior.push(line);
  w.stage = "play";
  const company = (w.companies.lab = {
    id: "lab",
    name: "Relay Works",
    owned: false,
    manager: "iris",
    cash: 36000,
  });
  for (const [id, name, role, bio] of [
    [
      "iris",
      "Iris Vale",
      "manager",
      "I scheduled small lab teams for five years. I handle payroll, milestones and interviews.",
    ],
    [
      "sol",
      "Sol Rao",
      "researcher",
      "I build discrete simulations and have reproduced single-server queue tests.",
    ],
    [
      "ada",
      "Ada Kim",
      "researcher",
      "I trained in algebra and independently audit timing models.",
    ],
  ])
    w.people[id] = {
      id,
      name,
      bio,
      role,
      company: company.id,
      pay: 300,
      practice: 0,
    };
  w.people.sol.specialty = "simulation";
  w.people.ada.specialty = "analysis";
  if (w.config.mode !== "hard") {
    w.work = "lab";
    w.role = "researcher";
    w.salary = 500 + Math.min(250, 10 * g.meta.skill);
    w.career.push({ joined: "lab", month: 0 });
  }
  note(
    w,
    "server",
    w.work
      ? "Hired at Relay Works as a junior researcher."
      : "Unemployed. Apply to Relay Works.",
  );
  checkpoint(g);
  return { background: w.field, job: w.work, team: w.people };
}
