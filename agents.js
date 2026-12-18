import { Worker, MessageChannel } from "node:worker_threads";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { parentPort, workerData, threadId } from "node:worker_threads";
import { z } from "zod";

class Wire {
  constructor(port) {
    this.port = port;
  }
  async start() {
    this.port.on("message", (m) => this.onmessage?.(m));
  }
  async send(m) {
    this.port.postMessage(m);
  }
  async close() {
    this.port.close();
    this.onclose?.();
  }
}
export function tool(server, name, description, schema, fn) {
  server.registerTool(
    name,
    { description, inputSchema: schema },
    async (args) => {
      try {
        return {
          content: [{ type: "text", text: JSON.stringify(await fn(args)) }],
        };
      } catch (e) {
        return { isError: true, content: [{ type: "text", text: e.message }] };
      }
    },
  );
}
export class Crew {
  pool = new Map();
  constructor(dialogue) {
    this.dialogue = dialogue;
  }
  async connect(id) {
    const { port1, port2 } = new MessageChannel();
    const server = new McpServer({ name: "lab-" + id, version: "1.0.0" });
    const slot = { server };
    tool(
      server,
      "brief",
      "Read my own record and active assignment",
      {},
      () => slot.job,
    );
    tool(
      server,
      "consult",
      "Discuss my own brief with the language model",
      {},
      async () => this.dialogue?.(slot.job) ?? null,
    );
    tool(
      server,
      "report",
      "Submit my reply to the harness",
      { answer: z.string(), data: z.unknown().optional() },
      (r) => {
        if (!slot.job || slot.report) throw Error("No outstanding task");
        slot.report = { ...r, id, thread: slot.worker.threadId };
        return true;
      },
    );
    await server.connect(new Wire(port1));
    const worker = (slot.worker = new Worker(
      new URL("./agents.js", import.meta.url),
      { workerData: { id, port: port2 }, transferList: [port2], execArgv: [] },
    ));
    this.pool.set(id, slot);
    worker.on("message", (msg) =>
      msg.error ? slot.reject?.(Error(msg.error)) : slot.resolve?.(slot.report),
    );
    worker.on("error", (e) => slot.reject?.(e));
    worker.on("exit", () => {
      slot.reject?.(Error("Agent disconnected"));
      if (this.pool.get(id) === slot) this.pool.delete(id);
    });
    return slot;
  }
  async ask(person, task, history = []) {
    const slot = this.pool.get(person.id) ?? (await this.connect(person.id));
    if (slot.job) throw Error("Agent busy");
    slot.job = { person, task, history: history.slice(-16) };
    try {
      return await new Promise((resolve, reject) => {
        Object.assign(slot, { resolve, reject });
        slot.worker.postMessage("think");
      });
    } finally {
      slot.job = slot.report = slot.resolve = slot.reject = null;
    }
  }
  async prune(people) {
    for (const [id, s] of this.pool) {
      if (!people[id]) {
        await s.server.close();
        await s.worker.terminate();
        this.pool.delete(id);
      }
    }
  }
  async close() {
    await Promise.all(
      [...this.pool.values()].map(async (s) => {
        await s.server.close();
        await s.worker.terminate();
      }),
    );
    this.pool.clear();
  }
}
if (parentPort && workerData?.port) {
  const client = new Client({
    name: "agent-" + workerData.id,
    version: "1.0.0",
  });
  await client.connect(new Wire(workerData.port));
  const call = async (name, args = {}) => {
    let r = await client.callTool({ name, arguments: args });
    if (r.isError) throw Error(r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  parentPort.on("message", async () => {
    try {
      const brief = await call("brief");
      if (brief.person.id !== workerData.id) throw Error("Wrong thread");
      const r = await decide(brief, call);
      await call("report", r);
      parentPort.postMessage({ done: true });
    } catch (e) {
      parentPort.postMessage({ error: e.message });
    }
  });
}
async function decide({ person: p, task: t, history }, call) {
  const consult = async (fallback) => ({
    answer: (await call("consult")) || fallback,
  });
  switch (t.kind) {
    case "design": {
      const plan = await call("consult");
      return { answer: plan.rationale, data: plan };
    }
    case "fit": {
      const [a, b, c] = t.training;
      const quadratic = (c - 2 * b + a) / 2,
        linear = b - a - quadratic;
      const predictions = Array.from(
        { length: t.size },
        (_, x) => a + linear * x + quadratic * x * x,
      );
      return {
        answer:
          "Finite differences give y = " +
          a +
          " + " +
          linear +
          "x + " +
          quadratic +
          "x².",
        data: predictions,
      };
    }
    case "forecast": {
      const [a, b, c] = t.training;
      const series = [a, b, c];
      while (series.length < t.size)
        series.push(3 * series.at(-1) - 3 * series.at(-2) + series.at(-3));
      return {
        answer:
          "I used the zero third-difference recurrence on the training samples only.",
        data: series,
      };
    }
    case "plan":
      if (p.role !== "manager")
        throw Error("Only managers schedule experiments");
      return {
        answer:
          "I can reserve one month for the model and an independent check. Estimated direct cost $100.",
        data: { cost: 100, months: 1 },
      };
    case "simulate": {
      if (p.role !== "researcher" || p.specialty !== "simulation")
        throw Error("Missing simulation experience");
      // Event model: release jobs at fixed intervals and schedule the first idle machine.
      const free = Array(t.units).fill(0),
        finish = [];
      for (let j = 0; j < t.count; j++) {
        const k = free.indexOf(Math.min(...free));
        free[k] = Math.max(free[k], j * t.interval) + t.service;
        finish.push(free[k]);
      }
      return {
        answer:
          "The last job completed at tick " +
          finish.at(-1) +
          ". Assumes identical units, fixed arrivals and no failures.",
        data: finish,
      };
    }
    case "audit": {
      if (p.role !== "researcher" || p.specialty !== "analysis")
        throw Error("Missing proof experience");
      // Independent bound for deterministic parallel service, no simulation.
      const expected = Array.from(
        { length: t.count },
        (_, i) =>
          t.service +
          i * t.interval +
          Math.floor(i / t.units) *
            Math.max(0, t.service - t.units * t.interval),
      );
      return {
        answer:
          "Each group of " +
          t.units +
          " jobs adds at most one service period of congestion. My predicted final tick is " +
          expected.at(-1) +
          ".",
        data: expected,
      };
    }
    case "interview":
      return consult(
        p.bio +
          " I would start by reproducing a small known result and recording the assumptions. My monthly salary is $" +
          p.pay +
          ".",
      );
    case "select": {
      const selection = await call("consult");
      return {
        answer: selection?.reason || "Inviting two candidates for interviews.",
        data: selection?.ids || ["me", t.ids[0]],
      };
    }
    case "screen":
      return consult(
        "What did you personally test, and how did you check it? I need a concrete example.",
      );
    case "talk": {
      const last = history.filter((m) => m.who !== p.id).at(-1);
      return consult(
        p.bio +
          (last
            ? " My latest update was “" + last.text.slice(0, 200) + "”."
            : "") +
          (p.role === "manager"
            ? " I can arrange an interview or schedule a trial."
            : " I can help with a bounded timing study."),
      );
    }
    default:
      throw Error("Unknown assignment");
  }
}
