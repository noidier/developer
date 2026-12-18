import { runClock, interrupt, pause } from "./clock.js";
import { controls, control, playback, visible } from "./playback.js";
import { billing, allocate } from "./budget.js";
import { retryCharges } from "./pi.js";
import { remote } from "./router.js";
import { Deadlock } from "./panel.js";
import { handleSplit, decideCase } from "./rulings.js";
import { flushRulings } from "./storage.js";
const owner = memory.scope === "shared";
import { observeRoutes } from "./router.js";
import { memory } from "./memory.js";
import { propose } from "./proposal.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Crew, tool } from "./agents.js";
import {
  inspectIntegrity,
  write,
  flag,
  pendingReviews,
  saveReplay,
  feedback,
} from "./storage.js";
import { act } from "./game.js";
import { judge, review, speak } from "./model.js";
import { note } from "./career.js";

const server = new McpServer(
  { name: "first-principles", version: "0.1.0" },
  {
    instructions:
      "Run First Principles as a chat game. Inspect on entry. Use the player’s own words for character, job interviews and choices. Ask one question at a time. Never invent state or act on behalf of the player. Do not penalise exploratory questions. Report depth reversals and warnings verbatim. IDs are strings.",
  },
);
// Idle checks never advance time or prompt an NPC.
const monitor = setInterval(() => {
  try {
    inspectIntegrity();
    flushRulings();
  } catch (error) {
    console.error(error.message);
  }
}, 2500);
monitor.unref();
let retrying = false;
setInterval(async () => {
  if (retrying) return;
  retrying = true;
  try {
    await retryCharges();
  } catch {
  } finally {
    retrying = false;
  }
}, 30000).unref();
let year;
const crew = new Crew((job) => speak({ ...job, year }));
let tail = Promise.resolve();
let routes = [];
const commands = [];
observeRoutes((r) => {
  routes.push(r);
  if (r.escalated) flag(r);
});
function enqueue(fn) {
  const promise = tail.then(fn);
  tail = promise.catch(() => {});
  return promise;
}
function register(name, description, schema, action = name) {
  if (
    !["reviews", "feedback", "propose", "rule", "playback", "reserve"].includes(
      name,
    )
  )
    commands.push([name, description, Object.keys(schema)]);
  tool(
    server,
    name,
    description,
    { ...schema, expectedRevision: z.number().int().optional() },
    (args) => {
      const reading = ["inspect", "paper", "reviews", "save_replay"].includes(
        name,
      );
      if (!reading) interrupt();
      const result = tail.then(async () => {
        routes = [];
        let { rev, g } = inspectIntegrity();
        if (name === "save_replay") return saveReplay(args.title);
        if (name === "playback") {
          const result = control(rev, g, args);
          await crew.prune(visible(g).world?.people || {});
          return { ...result, billing: billing() };
        }
        if (name === "reserve") {
          if (g.pending || g.playback?.preview != null)
            throw Error(
              "Finish the pending case or return to live mode first.",
            );
          allocate(args.tokens);
          if (g.playback?.auto && g.world?.stage === "play" && args.tokens > 0)
            control(rev, g, { command: "resume" });
          else pause(g, rev, "Allowance changed");
          return billing();
        }
        if (g.playback?.preview != null) {
          if (!reading) throw Error("Preview is read-only. Use /return.");
          const original = g.playback;
          g = visible(g);
          g.playback = original;
        }
        if (!reading) rev = pause(g, rev, "Player interjection");

        if (name === "reviews")
          return { scope: memory.scope, flags: pendingReviews() };
        if (name === "feedback") return feedback(args.id, args.text);
        if (g.pending && name !== "rule" && name !== "paper")
          return {
            pending: g.pending,
            revision: rev,
            scope: memory.scope,
            billing: billing(),
          };
        if (name === "propose") {
          const proposal = await propose(g.world, args.text, commands);
          return { proposal, revision: rev, routes, scope: memory.scope };
        }
        if (
          args.expectedRevision !== undefined &&
          args.expectedRevision !== rev
        )
          throw Error("This proposal has expired. Inspect and retry.");
        delete args.expectedRevision;
        year = g.world ? g.world.year + Math.floor(g.world.month / 12) : null;
        if (!g.world && name === "inspect")
          return {
            next: "State a milestone, target year, estimated years and mode.",
          };
        const input = { ...args, action: action || args.action };
        if (name === "rule") {
          const { result, ruling } = await decideCase(g, crew, args, owner);
          write(rev, g, ruling);
          flushRulings();
          return { result, ruling };
        }
        let response;
        try {
          response = await act(g, crew, input, judge, review);
        } catch (e) {
          if (!(e instanceof Deadlock)) throw e;
          const fresh = inspectIntegrity();
          if (fresh.rev !== rev)
            throw Error("Campaign changed. Retry this action.");
          const split = handleSplit(fresh.g, input, e.record, owner);
          fresh.g.routing = routes.map(({ preview, ...r }) => r);
          write(rev, fresh.g);
          return { ...split, routes, scope: memory.scope };
        }
        if (name !== "inspect" && name !== "paper") {
          const w = g.world;
          if (
            !response?.verdict &&
            !response?.outcome?.verdict &&
            !response?.restart &&
            w.stage === "play" &&
            ![
              "chat",
              "interview",
              "recruit",
              "apply",
              "study",
              "fit",
              "train",
            ].includes(input.action)
          ) {
            note(
              w,
              "me",
              [input.action, input.text, input.company, input.id, input.months]
                .filter(Boolean)
                .join(" · "),
            );
          }
          g.routing = routes.map(({ preview, ...r }) => r);
          write(
            rev,
            g,
            undefined,
            true,
            input.action + (response?.verdict ? " · " + response.verdict : ""),
          );
          await crew.prune(w.people);
        }
        return name === "inspect"
          ? {
              ...response,
              revision: rev,
              scope: memory.scope,
              playback: playback(g),
              billing: billing(),
              provider: remote ? "OpenRouter" : "Ollama",
            }
          : routes.length
            ? { ...response, routes, scope: memory.scope }
            : response;
      });
      tail = result.catch(() => {});
      return result;
    },
  );
}
const str = z.string().trim().min(1).max(700),
  id = z
    .string()
    .regex(/^[a-z0-9]+$/)
    .max(24),
  ids = z.array(id).min(1).max(6),
  pos = z.number().int().positive();
register(
  "inspect",
  "Read current character, finances, team, notes and recent thread history. Optional NPC id.",
  { id: id.optional() },
);
register(
  "start",
  "New campaign only. Ask the player for their ambition and estimate. Headroom is fixed at 20%.",
  {
    goal: str,
    target: pos.max(10000),
    years: pos.max(500),
    mode: z.enum(["easy", "standard", "hard"]),
  },
);
register(
  "bio",
  "Submit exactly one player-written line or answer to the current character question.",
  { text: str },
);
register(
  "chat",
  "Speak directly to NPC id. Routed to self and their manager instantly. No orders executed by dialogue alone.",
  { id, text: str },
);
register(
  "career",
  "advance requires months, train requires a drill in text, retarget requires a goal in text. provoke triggers dismissal. save replaces quicksave.",
  {
    action: z.enum(["advance", "quit", "provoke", "train", "retarget", "save"]),
    months: pos.max(120).optional(),
    text: str.optional(),
  },
  null,
);
register(
  "meeting",
  "apply for a job, recruit for company plus specialty, shortlist once with ids, interview with text (candidate id if recruiting), then hire or dismiss by id.",
  {
    action: z.enum([
      "apply",
      "recruit",
      "shortlist",
      "interview",
      "hire",
      "dismiss",
    ]),
    specialty: z.enum(["analysis", "simulation", "manager"]).optional(),
    company: id.optional(),
    ids: ids.optional(),
    id: id.optional(),
    text: str.optional(),
  },
  null,
);
register(
  "business",
  "found after leaving: text=name, amount>=1000, optional cofounder id (easy requires sol or ada). Otherwise provide company. invite/fire use NPC id. join as researcher. promote needs documented reason in text.",
  {
    action: z.enum([
      "found",
      "invite",
      "join",
      "promote",
      "fire",
      "sell",
      "liquidate",
    ]),
    company: id.optional(),
    id: id.optional(),
    amount: pos.max(100000000).optional(),
    text: str.optional(),
  },
  null,
);
register(
  "investigate",
  "Ask the simulation agent to design and run a bounded throughput experiment or cite existing work. One month and $100 if new.",
  { text: str },
);
register(
  "launch",
  "Launch a validated simulation report from your managed company. Include at least one local paper plus any supplier product papers. Costs $200 plus $100 per supplier.",
  { company: id, text: str, ids },
);
register(
  "study",
  "Commission a discrete simulation of a deterministic queue. Jobs arrive at interval ticks and require service ticks each. Start with 1 or 2 units. Repeat to cite free of charge.",
  {
    project: str,
    units: pos.max(64),
    count: pos.max(200),
    interval: pos.max(10000),
    service: pos.max(10000),
  },
);
register(
  "fit",
  "Test a quadratic law from evenly spaced integer measurements. Agents train on the first three and cross-check the remainder.",
  {
    project: str,
    observations: z.array(z.number().int().min(-1e7).max(1e7)).min(5).max(50),
  },
);
register(
  "correct",
  "Explicitly correct input measurements for a fit note. Withdraws dependent results and products. Provide a full replacement series.",
  {
    id,
    observations: z.array(z.number().int().min(-1e7).max(1e7)).min(5).max(50),
  },
);
register(
  "paper",
  "Retrieve full reproducible evidence and provenance by note id.",
  { id },
);
register(
  "submit",
  "Commit a research claim with cited paper ids. Set final only when explicitly attempting the campaign milestone. Unsupported claims trigger rollback.",
  { text: str, ids, final: z.boolean().default(false) },
);
register(
  "propose",
  "Pi translates a player line into a proposed MCP call. Review before executing. Use revision as expectedRevision.",
  { text: str },
);
register(
  "reviews",
  "List local high-tier answers awaiting optional feedback and its visibility.",
  {},
);
register(
  "feedback",
  "Only on an explicit player feedback command. Save their exact words for this review ID. Owner feedback is shared.",
  { id: z.string().min(1).max(40), text: str.max(500) },
);
register(
  "rule",
  "Only after the owner explicitly resolves a disputed case. Record their exact reason in RULINGS.md.",
  { id: str, decision: z.enum(["allow", "reject"]), reason: str },
);
register(
  "playback",
  "Timeline controls. Rewind steps are committed turns. Skip-back previews history until return.",
  { command: z.enum(controls), steps: pos.max(1000).optional() },
);
register(
  "reserve",
  "Set the remaining Auto token allowance to the explicit player amount. Zero pauses Auto.",
  { tokens: z.number().int().min(0).max(100000000) },
);
register(
  "save_replay",
  "Freeze a named replay of the current run up to this revision.",
  { title: str.max(100) },
);
const stop = await runClock({
  enqueue,
  crew,
  review,
  reset: () => {
    routes = [];
    return routes;
  },
});
server.server.onclose = () => {
  stop();
  return crew.close();
};
await server.connect(new StdioServerTransport());
process.stdin.on("end", () => {
  stop();
  crew.close();
});
