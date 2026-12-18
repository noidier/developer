import { randomUUID } from "node:crypto";
import { inspectIntegrity, write } from "./storage.js";
import { initialize, tick, playback } from "./playback.js";
import { background } from "./interrupt.js";
import { remote } from "./router.js";
import { billing, completeTurn } from "./budget.js";
let active;
export function interrupt() {
  active?.abort();
}
export function pause(g, rev, reason) {
  if (g.playback && !g.playback.paused) {
    g.playback.paused = true;
    g.playback.reason = reason;
    write(rev, g, undefined, false);
    return rev + 1;
  }
  return rev;
}
export async function runClock({ enqueue, crew, review, reset }) {
  await initialize();
  let scheduled = false;
  const clock = setInterval(() => {
    if (scheduled) return;
    scheduled = true;
    enqueue(async () => {
      const { g, rev } = inspectIntegrity();
      const p = playback(g);
      if (!g.playback || p.paused || g.pending) return;
      if (remote && p.auto && billing().remaining === 0) {
        pause(g, rev, "Set your Auto allowance with /reserve");
        return;
      }
      if (p.last && Date.now() - p.last < (p.fast ? 1000 : 5000)) return;
      const controller = (active = new AbortController());
      controller.signal.turn = randomUUID();
      const routes = reset();
      try {
        const completed = await background.run(controller.signal, () =>
          tick(crew, Date.now(), review, routes),
        );
        if (completed) completeTurn(controller.signal.turn);
      } catch (e) {
        controller.abort();
        const current = inspectIntegrity();
        if (current.rev === rev)
          pause(
            current.g,
            rev,
            e.name === "AbortError" ? "Interrupted" : e.message,
          );
      } finally {
        active = null;
      }
    })
      .catch((e) => console.error(e.message))
      .finally(() => {
        scheduled = false;
      });
  }, 350);
  clock.unref();
  return () => {
    clearInterval(clock);
    interrupt();
  };
}
