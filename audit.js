import { check } from "./career.js";

function amount(n, label) {
  check(Number.isSafeInteger(n) && n >= 0, "Invalid " + label);
}
function auditWorld(w, meta) {
  if (!w) return;
  amount(w.cash, "personal cash");
  amount(w.month, "calendar");
  check(w.month <= meta.months, "Calendar exceeds total lifetime");
  check(
    ["intro", "experience", "test", "conclusion", "play", "won"].includes(
      w.stage,
    ),
    "Invalid campaign stage",
  );
  check(
    w.role === null
      ? !w.work
      : !!w.companies[w.work] && !w.companies[w.work].closed,
    "Invalid employer",
  );
  for (const c of Object.values(w.companies)) {
    amount(c.cash, "cash at " + c.name);
    if (c.manager === "me")
      check(
        w.role === "manager" && w.work === c.id,
        "Conflicting manager assignment",
      );
    else if (c.manager) {
      const mgr = w.people[c.manager];
      check(
        mgr?.role === "manager" && mgr.company === c.id,
        "Missing manager at " + c.name,
      );
    }
    for (const p of c.products || []) {
      amount(p.monthly, "contract value");
      amount(p.remaining, "contract duration");
      if (!p.withdrawn)
        check(
          p.ids.every((id) => w.papers[Number(id) - 1]?.supported),
          "Product lacks active evidence",
        );
    }
  }
  if (w.role === "manager")
    check(
      w.companies[w.work]?.manager === "me",
      "Missing management authority",
    );
  for (const p of Object.values(w.people)) {
    amount(p.pay, "salary");
    amount(p.practice, "practice");
    check(p.practice <= 12, "Practice exceeds cap");
    if (p.company)
      check(
        w.companies[p.company] && !w.companies[p.company].closed,
        "Invalid employee assignment",
      );
  }
  for (const [index, p] of w.papers.entries()) {
    check(
      p.id === index + 1 && p.month <= w.month && w.companies[p.company],
      "Bad research provenance",
    );
    check(p.model.id !== p.audit.id, "Author cannot audit own paper");
    if (p.retracted) {
      check(!p.supported, "Withdrawn result marked supported");
      continue;
    }
    if (p.dependsOn)
      check(
        p.dependsOn < p.id && !w.papers[p.dependsOn - 1]?.retracted,
        "Dependency withdrawn",
      );
    const { observations: o, count, service, interval, units } = p.task;
    const n = o?.length ?? count;
    check(
      p.model.data.length === n && p.audit.data.length === n,
      "Incomplete trial",
    );
    let supported = true;
    for (let i = 0; i < n; i++) {
      const expected = o
        ? o[0] +
          i * (o[1] - o[0]) +
          ((i * (i - 1)) / 2) * (o[2] - 2 * o[1] + o[0])
        : Math.max(i * interval, p.model.data[i - units] ?? 0) + service;
      check(
        Number.isSafeInteger(expected) &&
          expected === p.model.data[i] &&
          expected === p.audit.data[i],
        "Failed reproduction of note " + p.id,
      );
      if (o && expected !== o[i]) supported = false;
    }
    check(p.supported === supported, "Incorrect research verdict");
  }
  for (const c of w.claims || [])
    if (!c.withdrawn)
      check(
        c.ids.every((i) => w.papers[Number(i) - 1]?.supported),
        "Claim lacks evidence",
      );
}
export function audit(g) {
  for (const k of ["months", "skill", "acumen", "runs"]) amount(g.meta[k], k);
  auditWorld(g.world, g.meta);
  if (g.save) {
    auditWorld(g.save, g.meta);
    check(
      g.world &&
        g.save.month <= g.world.month &&
        g.world.checkpoint === g.save.checkpoint,
      "Invalid quicksave",
    );
  }
}
