import { output, statusChanges } from "./terminal.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createInterface } from "node:readline";

const client = new Client({ name: "first-principles-chat", version: "1" });
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ["server.js"],
    cwd: import.meta.dirname,
    env: process.env,
  }),
);
const { tools } = await client.listTools();
const seen = new Set();
const call = async (name, args = {}) => {
  const result = await client.callTool({ name, arguments: args }, undefined, {
    timeout: 180000,
  });
  if (result.isError) throw Error(result.content[0].text);
  const reply = JSON.parse(result.content[0].text);
  for (const r of reply.routes || [])
    if (r.escalated && !seen.has(r.id)) {
      seen.add(r.id);
      output(
        "⚑ " +
          r.kind +
          " · " +
          r.reason +
          " → " +
          r.selected +
          " · " +
          r.preview +
          "\nOptional " +
          reply.scope +
          " feedback: /feedback " +
          r.id +
          " your comments",
      );
    }
  return reply;
};

let thread = "me",
  pending;
function showCase(p) {
  return [
    "⚑ Three split votes · " + p.input.action,
    p.input.text || p.input.goal,
    ...p.record.rounds.map(
      (round, i) =>
        "Round " +
        (i + 1) +
        "\n" +
        round
          .map(
            (r) =>
              r.role +
              " · " +
              (r.pass === null ? "abstain" : r.pass ? "allow" : "reject") +
              " · " +
              r.reason,
          )
          .join("\n"),
    ),
    "Your ruling will be logged to RULINGS.md. Type /rule " +
      p.id +
      " allow <reason> or /rule " +
      p.id +
      " reject <reason>.",
  ].join("\n");
}
function status(w, prior) {
  if (w.pending) return showCase(w.pending);
  if (!w.stage)
    return "Describe your goal, target year, estimated years and difficulty.\nExample: Verify a quadratic model by 2015, 20 years, standard.";
  if (w.stage === "won")
    return (
      "Milestone reached! " +
      (w.meta.months / 12).toFixed(2) +
      " lifetime years."
    );
  if (w.stage !== "play") return w.prompt || "Write your " + w.stage + " line.";
  return statusChanges(w, prior);
}
const commands = tools.map((t) => [
  t.name,
  t.description,
  Object.keys(t.inputSchema.properties),
]);
async function route(w, line) {
  if (line.startsWith("/")) {
    const feedback = line.match(/^\/feedback\s+([a-f0-9-]+)\s+(.+)$/);
    if (feedback)
      return { name: "feedback", args: { id: feedback[1], text: feedback[2] } };
    const [, name, params] = line.match(/^\/(\w+)\s*(.*)$/) || [];
    return { name, args: params ? JSON.parse(params) : {} };
  }
  const m = line.match(/^@(\w+)\s+(.+)$/);
  if (m) return { name: "chat", args: { id: m[1], text: m[2] } };
  if (thread !== "me")
    return { name: "chat", args: { id: thread, text: line } };
  const { proposal, revision } = await call("propose", { text: line });
  if (!proposal) throw Error("Check /status for a pending decision.");
  return {
    ...proposal,
    args: { ...proposal.args, expectedRevision: revision },
  };
}
output(
  "\n▰ FIRST PRINCIPLES · Pi + MCP\n/help for actions · /exit to save and close\n",
);
let state = await call("inspect");
const rl = createInterface({ input: process.stdin, output: process.stdout });
output(status(state));
if (process.env.FP_DEV === "1")
  output(
    "DEV · /reserve N sets Auto tokens. Send /pause or a message to interrupt.",
  );
output(
  "Use /reviews for flagged Pi results. Your feedback is " +
    (state.scope || (await call("reviews")).scope) +
    ".",
);
const prompt = () => {
  if (process.stdin.isTTY) {
    rl.setPrompt(thread + " › ");
    rl.prompt();
  }
};
prompt();
let watching = false,
  busy = false;
const watch = setInterval(async () => {
  if (
    !process.stdin.isTTY ||
    watching ||
    busy ||
    !state.playback ||
    state.playback.paused
  )
    return;
  watching = true;
  try {
    const next = await call("inspect");
    if (!busy && next.revision > state.revision) {
      const update = status(next, state);
      state = next;
      if (!update) return;
      output("\n" + update);
      if (next.playback?.auto) {
        const review = await call("reviews");
        for (const flag of review.flags)
          if (!seen.has(flag.id)) {
            seen.add(flag.id);
            output(
              "⚑ " +
                flag.preview +
                " · /feedback " +
                flag.id +
                " your comments",
            );
          }
      }
      rl.prompt(true);
    }
  } catch (e) {
    output(e.message);
  } finally {
    watching = false;
  }
}, 1500);
watch.unref();
try {
  for await (const raw of rl) {
    busy = true;
    const prior = state;
    const line = raw.trim();
    try {
      if (line === "/exit") break;
      if (line.startsWith("/save-replay ")) {
        const saved = await call("save_replay", {
          title: line.slice(13).trim(),
        });
        output("Replay saved · " + saved.label + " · Rev " + saved.through);
        continue;
      }
      const playbackCommand = line.match(
        /^\/?(auto|manual|fast[- ]forward|normal|pause|resume|undo|rewind|fast[- ]rewind|skip[- ]back|return)(?:\s+(\d+))?$/i,
      );
      const tokens = line.match(/^\/reserve\s+(\d+)$/);
      if (playbackCommand || tokens) {
        pending = null;
        if (tokens) await call("reserve", { tokens: Number(tokens[1]) });
        else
          await call("playback", {
            command: playbackCommand[1].toLowerCase().replace(" ", "-"),
            steps: playbackCommand[2] ? Number(playbackCommand[2]) : undefined,
          });
        state = await call("inspect");
        output(status(state, prior) || "No change.");
        continue;
      }
      if (line.startsWith("/rule ")) {
        const match = line.match(
          /^\/rule\s+([a-f0-9-]+)\s+(allow|reject)\s+(.+)$/,
        );
        if (!match) throw Error("Use /rule ID allow|reject reason");
        const [, id, decision, reason] = match;
        const r = await call("rule", { id, decision, reason });
        state = await call("inspect");
        output("Recorded in RULINGS.md.", describe(r.result, r.ruling.action));
        continue;
      }
      if (line === "/help") {
        output(
          "/auto · /manual · /reserve N · /pause · /resume · /fast-forward · /normal · /undo · /rewind N · /fast-rewind · /skip-back N · /return",
        );
        output("/save-replay NAME · Save a replay through this turn");
        for (const [name, description] of commands)
          output("/" + name + "   " + description);
        output(
          'Use plain English, @id message, @id to switch thread, @me to return, /status, or /tool {"field":"value"}.',
        );
        continue;
      }
      if (line.startsWith("/feedback ") || line === "/reviews") {
        const req = await route(state, line);
        output(await call(req.name, req.args));
        continue;
      }
      if (line === "/status") {
        state = await call("inspect");
        output(status(state));
        continue;
      }
      if (/^@\w+$/.test(line)) {
        const id = line.slice(1);
        if (id === "me" || state.people?.[id]) thread = id;
        else output("Unknown thread");
        continue;
      }
      if (!line) continue;
      if (state.pending) {
        output(showCase(state.pending));
        continue;
      }
      let req;
      if (pending) {
        req = pending;
        pending = null;
        if (line.toLowerCase() !== "yes") {
          output("Cancelled.");
          continue;
        }
      } else {
        req = await route(state, line);
        if (!tools.some((t) => t.name === req.name)) throw Error("Try /help.");
        if (
          !line.startsWith("/") &&
          !["inspect", "paper", "chat", "bio"].includes(req.name)
        ) {
          pending = req;
          output(
            "Proposed MCP call:",
            JSON.stringify(req),
            "\nType yes to commit, anything else to cancel.",
          );
          continue;
        }
      }
      if (
        ["feedback", "reviews", "rule", "playback", "reserve"].includes(
          req.name,
        )
      )
        throw Error("Use /feedback or /reviews directly.");
      const r = await call(req.name, req.args);
      output(describe(r, req.name));
      state = await call("inspect");
      if (!state.people?.[thread]) thread = "me";
      if (state.stage === "play") {
        const update = status(state, prior);
        if (update) output(update);
      }
    } catch (e) {
      output(e.message);
    } finally {
      busy = false;
      prompt();
    }
  }
} finally {
  clearInterval(watch);
  await client.close();
  rl.close();
}

function describe(r, name) {
  if (r.pending) return showCase(r.pending);
  if (r.candidates)
    return [
      ...r.candidates.map((c) => "@" + c.id + " · " + c.answer),
      r.shortlist && "Shortlist · " + r.shortlist.join(", "),
      r.reason,
      r.question,
      r.next,
    ]
      .filter(Boolean)
      .join("\n");
  if (r.answer) return r.answer;
  if (r.next)
    return [r.restart, r.warning, r.reason, r.next].filter(Boolean).join("\n");
  if (r.team)
    return r.job
      ? "Welcome to Relay Works. Talk to @iris about your assignment."
      : "Your first task is to apply for a job at Relay Works.";
  if (r.outcome)
    return (
      r.designedBy + " · " + r.assumptions + "\n" + describe(r.outcome, "study")
    );
  if (r.verdict)
    return (
      r.verdict +
      " · " +
      r.reason +
      "\nRestored save " +
      r.restored +
      ". " +
      r.monthsReverted +
      " months reverted. Your lifetime clock keeps running."
    );
  if (r.model && name !== "paper")
    return [
      "Note " + r.id + " · " + (r.supported ? "Supported" : "Falsified"),
      r.model.id + " · " + r.model.answer,
      r.audit.id + " · " + r.audit.answer,
      r.scope,
    ].join("\n");
  if (r.hired !== undefined)
    return r.hired
      ? "You got the job at Relay Works."
      : "You were not selected. Try another interview.";
  const { routes, scope, ...value } = r;
  return JSON.stringify(value, null, 2);
}
