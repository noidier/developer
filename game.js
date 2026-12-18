import { launch } from "./product.js";
import { lookup } from "./archive.js";
import {
  check,
  start,
  advance,
  checkpoint,
  biography,
  leave,
  note,
  history,
  fail,
} from "./career.js";
import { study, investigate, correct } from "./research.js";
const pay = 300;
function spend(w, n) {
  check(w.cash >= n, "Insufficient personal cash");
  w.cash -= n;
}
function owner(w, id) {
  const c = w.companies[id];
  check(c?.owned && !c.closed, "Specify an owned company");
  return c;
}
const roster = (w, c) => Object.values(w.people).filter((p) => p.company === c);
function retireRoom(w) {
  if (!w.room) return;
  for (const id of w.room.ids) if (w.people[id]?.candidate) delete w.people[id];
  w.room = null;
}
async function meeting(w, crew, a) {
  const apply = a.action === "apply";
  check(!w.room, "Finish current interviews first");
  const c = apply ? w.companies.lab : owner(w, a.company);
  if (apply) check(!w.work, "Leave current job first");
  else check(c.manager === "me", "Only the managing avatar can recruit");
  const ids = [];
  const names = ["Noor", "Emi", "Theo", "Kai", "Jo", "Rae", "Vic", "Lin"];
  const specialty = apply ? "simulation" : a.specialty;
  check(
    ["analysis", "simulation", "manager"].includes(specialty),
    "Choose analysis, simulation or manager",
  );
  for (let i = 0; i < 3; i++) {
    const id = "p" + ++w.serial,
      name = names[w.serial % names.length] + " " + w.serial;
    const skill = {
      analysis: "verified algebraic bounds",
      simulation: "built event models",
      manager: "scheduled teams",
    }[specialty];
    w.people[id] = {
      id,
      name,
      role: specialty === "manager" ? "manager" : "researcher",
      specialty,
      practice: i,
      pay: pay + i * 50,
      bio:
        "I " +
        skill +
        " for " +
        (i + 1) +
        " years in " +
        ["transport", "manufacturing", "education"][i] +
        ".",
      candidate: true,
    };
    ids.push(id);
  }
  const candidates = await Promise.all(
    ids.map((id) =>
      crew.ask(w.people[id], {
        kind: "interview",
        question: apply
          ? "Introduce yourself with a specific example from your own background."
          : a.text || "Introduce yourself.",
      }),
    ),
  );
  const audience = ["me", ...ids, c.manager];
  if (a.text || apply) note(w, "me", a.text || w.bio.at(-1), audience);
  for (const r of candidates) note(w, r.id, r.answer, audience);
  w.room = { ids, company: c.id, apply, phase: apply ? "individual" : "group" };
  if (apply) {
    const selection = await crew.ask(w.people.iris, {
      kind: "select",
      ids,
      options: [
        { id: "me", experience: w.bio, pitch: a.text },
        ...candidates.map((r) => ({ id: r.id, pitch: r.answer })),
      ],
    });
    const shortlist = selection.data;
    check(
      Array.isArray(shortlist) &&
        shortlist.length === 2 &&
        new Set(shortlist).size === 2 &&
        shortlist.every((i) => i === "me" || ids.includes(i)),
      "Invalid shortlist from manager. Retry the meeting.",
    );
    note(w, "iris", selection.answer, audience);
    if (!shortlist.includes("me")) {
      retireRoom(w);
      return { candidates, shortlist, hired: false, reason: selection.answer };
    }
    const rival = shortlist.find((i) => i !== "me");
    const rivalReply = await crew.ask(
      w.people[rival],
      {
        kind: "interview",
        question: "Describe one concrete test and how you checked it.",
      },
      history(w, rival),
    );
    note(w, rival, rivalReply.answer, ["iris", rival]);
    w.room.rival = rivalReply.answer;
    const question = await crew.ask(
      w.people.iris,
      {
        kind: "screen",
        question:
          "As hiring manager, ask the player ONE direct interview question about how they checked a result from their own background. End with a question mark.",
        applicant: w.bio,
      },
      history(w, "iris").filter((entry) => entry.who === "me"),
    );
    if (!question.answer.includes("?"))
      question.answer =
        "Which test from your background did you carry out personally, and how did you verify the result?";
    note(w, "iris", question.answer, ["me", "iris"]);
    return {
      candidates,
      shortlist,
      question: question.answer,
      next: "Answer via interview with a specific test and result.",
    };
  }
  return {
    candidates,
    next: "Commit a shortlist of one or two candidate IDs.",
  };
}
export async function act(g, crew, a, judge, review) {
  const w = g.world,
    { action, text = "", id, company } = a;
  if (action === "start") {
    check(!w, "Campaign exists");
    const setup = start(g, a);
    const ruling = await review?.({
      rule: "Is the target plausibly reachable in the proposed time? A failure is advisory only.",
      goal: a.goal,
      year: setup.year,
      target: a.target,
    });
    if (ruling && !ruling.pass) setup.warning = ruling.reason;
    return setup;
  }
  check(w, "Start a campaign first");
  if (action === "bio") {
    const reply = await biography(g, text, judge);
    g.world.prompt = reply.next;
    return reply;
  }
  if (action === "paper") {
    const paper = w.papers.find((p) => String(p.id) === id);
    check(paper, "Specify paper id");
    return paper;
  }
  if (action === "inspect")
    return {
      meta: g.meta,
      ...w,
      messages: history(w, id || "me").slice(-50),
      papers: w.papers.map(({ model, audit, ...p }) => p),
    };
  check(w.stage === "play", "Finish your character first");
  if (a.automated) {
    const verdict = await review({
      rule: "Is this bounded one-month lab action feasible with the listed specialists, funds and recent directions? Allow routine scheduling unless it violates explicit instructions. A simulation does not require physical tests.",
      action: a,
      company: w.companies[w.work],
      staff: roster(w, w.work).map((p) => p.bio),
      prior: w.messages.slice(-5),
    });
    if (!verdict.pass) return fail(g, verdict.reason);
  }
  if (action === "advance") {
    check(!w.room, "Finish recruitment before advancing");
    return advance(g, a.months) ?? { month: w.month, cash: w.cash };
  }
  if (action === "retarget") {
    check(text, "Describe a milestone");
    w.config.goal = text;
    checkpoint(g);
    return w.config;
  }
  if (action === "sell" || action === "liquidate") {
    const c = owner(w, company);
    if (w.room?.company === company) retireRoom(w);
    if (w.work === company) leave(w);
    w.cash +=
      c.cash +
      (action === "sell"
        ? w.papers.filter((p) => p.company === company).length * 150
        : 0);
    c.owned = false;
    c.closed = action === "liquidate";
    c.cash = 0;
    for (const p of roster(w, company)) p.company = null;
    c.manager = null;
    return { cash: w.cash };
  }
  check(!w.retired, "Retired. Advance time or sell holdings.");
  const p = w.people[id],
    r = w.room;
  if (action === "chat") {
    check(p && p.id === id && text, "Specify NPC id and message");
    const manager = w.companies[p.company]?.manager;
    const recipients = ["me", id, manager].filter(Boolean);
    note(w, "me", text, recipients);
    const sources = lookup(w, text);
    const answer = await crew.ask(
      p,
      { kind: "talk", question: text, sources, brief: w.config.goal },
      history(w, id).slice(0, -1),
    );
    if (sources.length)
      answer.answer +=
        " " +
        sources.map((s) => s.title + " (" + s.year + ") " + s.url).join(" ");
    note(w, id, answer.answer, recipients);
    return { ...answer, reportedTo: recipients };
  }
  if (action === "apply" || action === "recruit") return meeting(w, crew, a);
  if (action === "shortlist") {
    check(
      r?.phase === "group" &&
        a.ids?.length &&
        a.ids.length < r.ids.length &&
        new Set(a.ids).size === a.ids.length &&
        a.ids.every((i) => r.ids.includes(i)),
      "One irreversible shortlist of 1–2 distinct candidates",
    );
    for (const i of r.ids) if (!a.ids.includes(i)) delete w.people[i];
    r.phase = "individual";
    r.ids = a.ids;
    return r;
  }
  if (action === "interview") {
    check(
      r?.phase === "individual" && text,
      "No individual interview or missing answer",
    );
    if (r.apply) {
      note(w, "me", text, ["me", "iris"]);
      const screening = await review?.({
        rule: "Select a junior applicant if the answer describes a concrete test and how they checked its result. Do not require advanced experience.",
        answer: text,
        bio: w.bio,
        otherInterview: r.rival,
      });
      const hired =
        screening?.pass ??
        (text.length >= 30 &&
          /test|check|compar|measur|reproduc|verif|observ|repeat|tried|result/i.test(
            text,
          ));
      if (hired) {
        w.work = "lab";
        w.role = "researcher";
        w.salary = 500 + Math.min(250, 10 * g.meta.skill);
        w.career.push({ joined: "lab", month: w.month });
      }
      note(
        w,
        "iris",
        hired
          ? "Welcome aboard. Salary $" + w.salary + " per month."
          : "We needed a concrete test. Apply again with an example.",
        ["me", "iris"],
      );
      retireRoom(w);
      return { hired };
    }
    check(
      r.ids.includes(id) && !p.interviewed,
      "Choose a shortlisted candidate once",
    );
    note(w, "me", text, ["me", id]);
    const answer = await crew.ask(
      p,
      { kind: "interview", question: text },
      history(w, id),
    );
    note(w, id, answer.answer, ["me", id]);
    p.interviewed = true;
    return answer;
  }
  if (action === "hire" || action === "dismiss") {
    check(
      r &&
        !r.apply &&
        r.phase === "individual" &&
        r.ids.includes(id) &&
        p.interviewed,
      "Interview a shortlisted candidate first",
    );
    const c = owner(w, r.company);
    check(c.manager === "me", "Manager required");
    if (action === "hire") {
      check(c.cash >= p.pay, "Reserve at least one salary");
      if (p.role === "manager") {
        check(r.ids.length === 1, "Resolve other candidates before handover");
        c.manager = id;
        leave(w);
      }
      p.company = c.id;
      delete p.candidate;
    } else delete w.people[id];
    r.ids = r.ids.filter((i) => i !== id);
    if (!r.ids.length) w.room = null;
    return { action, id };
  }
  check(!r, "Finish recruitment before changing assignments");
  switch (action) {
    case "correct":
      return correct(g, id, a.observations);
    case "investigate":
      return investigate(g, crew, text);
    case "launch":
      return launch(g, a, review);
    case "fit":
    case "study":
      return study(g, crew, a);
    case "submit": {
      check(text && a.ids?.length, "Describe the claim and cite note IDs");
      const papers = a.ids.map((i) => w.papers.find((p) => String(p.id) === i));
      if (papers.some((p) => !p?.supported))
        return fail(g, "Missing or falsified evidence.");
      const rule =
        "Does the cited evidence directly prove the entire proposed claim within its scope? If the goal is simulation or mathematical verification, an exact fit to the required samples suffices. Require physical tests only for a physical claim. " +
        (a.final
          ? "Check the supplied goal as written without adding requirements."
          : "");
      const verdict = await review({
        rule,
        claim: text,
        goal: w.config.goal,
        papers: papers.map(({ task, scope, model }) => ({
          task,
          scope,
          result: model.answer,
          predictions: model.data,
        })),
      });
      if (!verdict.pass)
        return fail(g, verdict.reason);
      (w.claims ??= []).push({ text, ids: a.ids });
      note(w, "server", "Accepted: " + text + " · " + verdict.reason);
      if (a.final) w.stage = "won";
      checkpoint(g);
      return { ...verdict, stage: w.stage, totalYears: g.meta.months / 12 };
    }
    case "save":
      checkpoint(g);
      return { saved: w.checkpoint };
    case "train": {
      check(text.length > 8, "Describe a specific drill");
      if (/instant|master|invincible|expert in|genius/i.test(text))
        return fail(g, "Training requires incremental practice.");
      const ruling = await review?.({
        rule: "Is this one feasible month of skill practice for this background? No new product or instant mastery.",
        background: w.bio,
        role: w.role,
        practice: text,
      });
      if (ruling && !ruling.pass) return fail(g, ruling.reason);
      const end = advance(g, 1);
      if (end) return end;
      const track = w.role === "manager" ? "acumen" : "skill";
      g.meta[track]++;
      note(w, "me", "Practice · " + text);
      return { track, practice: g.meta[track] };
    }
    case "quit":
    case "provoke": {
      check(w.work, "No employer");
      if (action === "provoke")
        check(w.work === "lab", "Only an employer can dismiss you");
      if (w.role === "manager")
        throw Error("Hire a successor or liquidate first");
      leave(w);
      return { status: action === "quit" ? "resigned" : "fired", cash: w.cash };
    }
    case "found": {
      check(!w.work && w.career.some((j) => j.left), "Leave employment first");
      check(
        text && a.amount >= 1000,
        "Name the company and commit at least $1,000",
      );
      if (w.config.mode === "easy")
        check(id, "Easy mode requires a co-founder");
      if (id)
        check(
          p?.role === "researcher" &&
            !p.candidate &&
            (p.company === "lab" || !p.company),
          "Invite an available former colleague",
        );
      spend(w, a.amount + (id ? 500 : 0));
      const key = "c" + ++w.serial;
      w.companies[key] = {
        id: key,
        name: text,
        owned: true,
        manager: "me",
        cash: a.amount,
        partner: id,
      };
      if (id) p.company = key;
      w.work = key;
      w.role = "manager";
      w.career.push({ joined: key, month: w.month });
      checkpoint(g);
      return w.companies[key];
    }
    case "invite": {
      const c = owner(w, company);
      check(
        c.manager === "me" &&
          ["sol", "ada"].includes(id) &&
          p.company === "lab",
        "Manage the destination and invite an available colleague",
      );
      spend(w, 500);
      p.company = company;
      return p;
    }
    case "join": {
      const c = owner(w, company);
      check(
        !w.work && c.manager && c.manager !== "me",
        "Hire an NPC manager first",
      );
      w.work = c.id;
      w.role = "researcher";
      return { work: w.work, role: w.role };
    }
    case "promote": {
      const c = owner(w, company);
      check(!w.work || w.work === company, "Leave your other role first");
      check(c.manager !== "me", "Already managing");
      const reason =
        c.cash < roster(w, company).reduce((n, x) => n + x.pay, 0) * 3
          ? "runway"
          : w.papers.some((p) => p.company === company) && g.meta.acumen >= 1
            ? "reorganisation"
            : null;
      if (!reason || !text.toLowerCase().includes(reason))
        return fail(
          g,
          "Promotion needs a documented runway crisis (<3 months) or a tested project and management practice for reorganisation.",
        );
      c.manager = "me";
      w.work = company;
      w.role = "manager";
      return { reason };
    }
    case "fire": {
      const c = owner(w, company);
      check(
        c.manager === "me" && p?.company === company,
        "You must manage this employee",
      );
      p.company = null;
      return { dismissed: id };
    }
    default:
      throw Error("Unknown action");
  }
}
