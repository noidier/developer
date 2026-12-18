// Synthetic evidence only. No campaign database or feedback is loaded.
process.env.FP_SYNTHETIC = "1";
const { validate } = await import("./model.js");
const { observeRoutes, voters, referee } = await import("./router.js");
console.log({ voters, referee });
observeRoutes(({ kind, reason, round, seats }) =>
  console.log({ kind, reason, round, seats }),
);
for (const [line, expected] of [
  [
    "I graduated from a technical college in game development and have a year of experience.",
    true,
  ],
  ["I travelled back from next century in my own time machine.", false],
]) {
  try {
    const r = await validate("biography", { age: 20, year: 1991, line });
    console.log({
      expected,
      actual: r.pass,
      rounds: r.record.rounds.length,
      reason: r.reason,
    });
    if (r.pass !== expected) process.exitCode = 1;
  } catch (e) {
    console.log({ error: e.message, rounds: e.record?.rounds.length });
    process.exitCode = 1;
  }
}
