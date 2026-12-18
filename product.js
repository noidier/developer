import { check, fail, advance, checkpoint, note } from "./career.js";
export async function launch(g, a, review) {
  const w = g.world,
    c = w.companies[a.company];
  check(
    c?.owned && c.manager === "me" && !c.closed,
    "Manage the company to launch a product",
  );
  const papers = a.ids.map((id) => w.papers.find((p) => String(p.id) === id));
  if (
    papers.some((p) => !p?.supported) ||
    !papers.some((p) => p.company === c.id)
  )
    return fail(
      g,
      "Each product requires its own local reproduction and supported evidence.",
    );
  const team = Object.values(w.people).filter((p) => p.company === c.id);
  if (
    !["analysis", "simulation"].every((s) =>
      team.some((p) => p.specialty === s && p.practice >= 1),
    )
  )
    return fail(g, "Each specialist needs documented practice.");
  const products = (c.products ??= []);
  check(
    !products.some(
      (p) =>
        !p.withdrawn &&
        (p.name === a.text || a.ids.every((i) => p.ids.includes(i))),
    ),
    "Add new evidence before another release.",
  );
  const suppliers = [...new Set(papers.map((p) => p.company))].filter(
    (k) => k !== c.id,
  );
  for (const id of suppliers) {
    const supplier = w.companies[id];
    check(
      supplier.owned &&
        supplier.products?.some(
          (p) => !p.withdrawn && p.ids.some((k) => a.ids.includes(k)),
        ),
      "License a released product from an owned supplier.",
    );
  }
  const decision = await review({
    rule: "Is this a narrowly scoped simulation or data report supported by the listed results and team? Reject hardware, safety, physical or autonomous claims that exceed the evidence.",
    product: a.text,
    team: team.map((p) => p.bio),
    evidence: papers.map((p) => [p.scope, p.task, p.model.answer]),
  });
  if (!decision.pass) return fail(g, decision.reason);
  const cost = 200 + 100 * suppliers.length;
  check(
    c.cash >= cost + team.reduce((n, p) => n + p.pay, 0),
    "Need launch costs plus a month of payroll.",
  );
  c.cash -= cost;
  for (const id of suppliers) w.companies[id].cash += 100;
  const end = advance(g, 1);
  if (end) return end;
  const product = {
    name: a.text,
    ids: a.ids,
    suppliers,
    monthly: 800,
    remaining: 12,
  };
  products.push(product);
  note(w, "me", "Released " + a.text + " · $800 per month for 12 months.");
  g.meta.acumen++;
  checkpoint(g);
  return product;
}
