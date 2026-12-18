import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  start,
  advance,
  biography,
  fail,
  checkpoint,
} from "./career.js";
export const config = {
  goal: "Test a robot",
  years: 20,
  target: 2015,
  mode: "standard",
};
test("reset impossible bio, restore money and timeline, retain subjective time and skill", async () => {
  const g = fresh();
  assert.equal(start(g, config).year, 1991);
  assert.ok((await biography(g, "I was born in 2030")).reset);
  for (const s of [
    "I repaired motors at home",
    "I tested circuits with Dad",
    "I retested a loose lead",
    "Junior repairer learning more",
  ])
    await biography(g, s);
  advance(g, 2);
  checkpoint(g);
  advance(g, 3);
  g.world.secret = true;
  g.meta.skill++;
  assert.equal(fail(g, "test").monthsReverted, 3);
  assert.equal(g.world.cash, 1000);
  assert.equal(g.world.secret, undefined);
  assert.equal(g.meta.months, 5);
  assert.equal(g.meta.skill, 1);
  advance(g, 120);
  advance(g, 120);
  advance(g, 46);
  assert.equal(g.meta.runs, 2);
  assert.equal(g.world.cash, 0);
  assert.equal(g.meta.months, 291);
  assert.equal(g.meta.skill, 1);
});
