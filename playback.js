import { interrupted } from "./interrupt.js";
import { Deadlock } from "./panel.js";
import { handleSplit } from "./rulings.js";
import { memory } from "./memory.js";
import { start, check, biography, note } from "./career.js";
import { act } from "./game.js";
import { frame, write, inspectIntegrity } from "./storage.js";
export const dev = process.env.FP_DEV === "1";
export const controls = [
  "auto",
  "manual",
  "fast-forward",
  "normal",
  "pause",
  "resume",
  "undo",
  "rewind",
  "fast-rewind",
  "skip-back",
  "return",
];

const defaults = () => ({
  auto: dev,
  fast: dev,
  paused: !dev,
  preview: null,
  turns: 0,
});
export const playback = (g) => g.playback ?? defaults();
export const visible = (g) =>
  g.playback?.preview != null ? frame(g.playback.preview) : g;

export async function initialize() {
  if (!dev) return;
  check(process.env.FP_DATA, "Dev mode requires a separate data directory");
  const { rev, g } = inspectIntegrity();
  if (!g.world) {
    start(g, {
      goal: "Benchmark warehouse throughput in simulation",
      years: 20,
      target: 2015,
      mode: "standard",
    });
    // A fixed dev fixture, never a shortcut in the player character flow.
    for (const line of [
      "I studied computing at a technical college.",
      "I simulated small queues with a tutor.",
      "I checked the event times against a hand calculation.",
      "Junior simulation trainee still learning about scheduling.",
    ])
      await biography(g, line);
    note(g.world, "server", "Development fixture · automated lab trials");
    g.playback = defaults();
    write(rev, g, undefined, false);
  }
}

export function control(rev, g, { command, steps }) {
  check(controls.includes(command), "Unknown playback command");
  const play = (g.playback ??= defaults());
  check(!g.pending, "Resolve the pending ruling first");
  if (
    play.preview != null &&
    !["return", "skip-back", "pause"].includes(command)
  )
    throw Error("Read-only preview. Use /return first.");
  if (["undo", "rewind", "fast-rewind", "skip-back"].includes(command)) {
    let view = visible(g),
      id;
    const turns =
      command === "undo" ? 1 : (steps ?? (command === "fast-rewind" ? 12 : 1));
    for (let i = 0; i < turns && view.head != null; i++) {
      id = view.head;
      view = frame(id);
    }
    check(id != null, "Already at the first available turn");
    play.paused = true;
    if (command === "skip-back") play.preview = id;
    else {
      const meta = g.meta;
      for (const k of Object.keys(g)) delete g[k];
      Object.assign(g, view, { meta, playback: play });
    }
  } else if (command === "return") {
    check(play.preview != null, "Not in preview");
    play.preview = null;
    play.paused = true;
  } else if (command === "pause") play.paused = true;
  else if (command === "manual") {
    play.auto = false;
    play.paused = true;
  } else if (command === "normal") play.fast = false;
  else {
    check(
      g.world?.stage === "play" && !g.world.room && !g.world.retired,
      "Finish character creation and interviews before resuming.",
    );
    if (command === "auto") play.auto = true;
    if (command === "fast-forward") play.fast = true;
    play.turns = 0;
    delete play.reason;
    play.paused = false;
  }
  play.last = Date.now();
  write(rev, g, undefined, false, command);
  return {
    command,
    ...play,
    month: visible(g).world?.month,
    revision: rev + 1,
  };
}
export async function tick(crew, now = Date.now(), review, routes = []) {
  const { rev, g } = inspectIntegrity(),
    p = g.playback,
    w = g.world;
  if (
    !p ||
    p.paused ||
    p.preview != null ||
    g.pending ||
    now - p.last < (p.fast ? 1000 : 5000)
  )
    return;
  p.last = now;
  const stop = (reason) => {
    p.paused = true;
    p.reason = reason;
    write(rev, g, undefined, false);
  };
  if (w?.stage !== "play" || w.room || w.retired || !w.work)
    return stop("Waiting for a career decision");
  const c = w.companies[w.work];
  if (
    c.owned &&
    c.cash <
      Object.values(w.people)
        .filter((x) => x.company === c.id)
        .reduce((sum, x) => sum + x.pay, 0) +
        100
  )
    return stop("Review payroll before continuing");
  let action = { action: "advance", months: 1 };
  // Auto only commissions scheduled trials. No hiring or launches.
  if (p.auto && w.month % 3 === 0 && c.cash >= 100 && c.manager) {
    const team = Object.values(w.people).filter((x) => x.company === c.id);
    if (
      ["analysis", "simulation"].every((s) =>
        team.some((x) => x.specialty === s),
      )
    ) {
      const trial = Math.floor(w.month / 3);
      action = {
        action: "study",
        project: "Throughput series",
        count: 12 + trial,
        interval: 2,
        service: 3 + (trial % 4),
        units: 1 + (trial % 2),
      };
    }
  }
  let outcome;
  try {
    if (p.auto && review) {
      action.automated = true;
    }
    outcome = await act(g, crew, action, undefined, review);
    interrupted();
  } catch (error) {
    interrupted();
    if (!(error instanceof Deadlock)) throw error;
    const fresh = inspectIntegrity();
    if (rev !== fresh.rev) throw Error("Stale automatic turn");
    handleSplit(fresh.g, action, error.record, memory.scope === "shared");
    fresh.g.playback.paused = true;
    fresh.g.playback.reason = "Three split votes";
    fresh.g.routing = routes.map(({ preview, ...r }) => r);
    write(rev, fresh.g);
    return;
  }
  g.routing = routes.map(({ preview, ...r }) => r);
  p.turns = (p.turns || 0) + 1;

  if (outcome.cited) await act(g, crew, { action: "advance", months: 1 });
  interrupted();
  if (outcome.verdict || outcome.restart || outcome.retired || outcome.closed)
    p.paused = true;
  if (g.world.stage === "play" && action.action === "advance")
    note(g.world, "server", "Calendar advanced one month.");
  write(rev, g, undefined, true, "Auto · " + action.action);
  return !outcome.verdict;
}
