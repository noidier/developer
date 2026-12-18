import { library, readReplay } from "./replay.js";
import { visible, playback } from "./playback.js";
import { billing } from "./budget.js";
import { remote } from "./router.js";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { monitor } from "./storage.js";
const port = Number(process.env.FP_VIEW || 4326);
const html = readFileSync(new URL("index.html", import.meta.url));
createServer((req, res) => {
  if (req.url === "/archive") req.url = "/";
  const replay = req.url.match(/^\/replays(?:\/([0-9a-f]{24})(?:\/(\d+))?)?$/);
  if (
    !["localhost", "127.0.0.1"].some(
      (h) => req.headers.host === h + ":" + port,
    ) ||
    req.method !== "GET" ||
    (!replay && !["/", "/state"].includes(req.url))
  ) {
    res.writeHead(403);
    res.end();
    return;
  }
  let snapshot;
  if (replay) {
    try {
      snapshot = replay[1]
        ? readReplay(
            replay[1],
            replay[2] == null ? undefined : Number(replay[2]),
          )
        : library();
    } catch {
      res.writeHead(404);
      res.end();
      return;
    }
  }
  if (req.url === "/state") {
    try {
      snapshot = monitor();
    } catch {
      res.writeHead(503);
      res.end();
      return;
    }
  }
  res.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Type":
      req.url === "/" ? "text/html;charset=utf-8" : "application/json",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Frame-Options": "DENY",
  });
  if (req.url === "/") return res.end(html);
  if (replay) return res.end(JSON.stringify(snapshot));
  const { rev, g, valid, error, checked } = snapshot;
  if (!valid || error) return res.end(JSON.stringify({ hold: true, rev }));
  let view;
  try {
    view = visible(g);
  } catch {
    return res.end(JSON.stringify({ hold: true, rev }));
  }
  res.end(
    JSON.stringify({
      billing: billing(),
      playback: playback(g),
      provider: remote ? "OpenRouter" : "Ollama",
      rev,
      meta: g.meta,
      pending: g.pending?.id,
      world: view.world,
      checked,
      routing: g.routing || [],
    }),
  );
}).listen(port, "127.0.0.1", () =>
  console.log("Observer · http://127.0.0.1:" + port),
);
