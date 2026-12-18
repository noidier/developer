import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleWidth } from "@earendil-works/pi-tui";
import { wrap, statusChanges } from "./terminal.js";
test("Pi wraps fields, Unicode and long responses at resized widths without repeating unchanged stats", () => {
  const w = {
    stage: "play",
    year: 1991,
    month: 0,
    role: "researcher",
    cash: 0,
    meta: { skill: 0, acumen: 0, months: 0 },
    companies: { lab: { owned: true, name: "Relay Works", cash: 36000 } },
    revision: 3,
    checkpoint: 1,
    people: { iris: { id: "iris", name: "Iris Vale" } },
    billing: { remaining: 1000 },
    provider: "OpenRouter",
    playback: { auto: true, fast: true, paused: false },
  };
  const paused = {
    ...w,
    playback: {
      ...w.playback,
      paused: true,
      reason: "Reserve at least 3135 available tokens for the next request.",
    },
  };
  const diff = statusChanges(paused, w);
  assert.doesNotMatch(diff, /Iris|Relay|Skill/);
  assert.match(diff, /Paused/);
  for (const width of [24, 32, 40, 60, 80, 120]) {
    const text = wrap(
      statusChanges(w) + "\n" + diff + "\n" + "計算🎮".repeat(70),
      width,
    );
    for (const line of text.split("\n"))
      assert.ok(visibleWidth(line) < width, line);
    assert.match(text, /No confirmed charge/);
    assert.match(text, /1,000 Auto tokens/);
    assert.match(text, /Running/);
  }
});
