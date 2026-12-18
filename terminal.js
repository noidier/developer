import {
  wrapTextWithAnsi,
  visibleWidth,
  stripTerminalSequences,
} from "@earendil-works/pi-tui";

export function wrap(text, columns = process.stdout.columns || 80) {
  const width = Math.max(2, Math.min(columns - 1, 92));
  return stripTerminalSequences(String(text))
    .replaceAll("\t", "  ")
    .split("\n")
    .flatMap((line) => {
      // Keep each stat and its value together when a whole field fits.
      const rows = [];
      let row = "";
      for (const field of line.split(" · ")) {
        const joined = row ? row + " · " + field : field;
        if (visibleWidth(joined) <= width) {
          row = joined;
          continue;
        }
        if (row) rows.push(row);
        const parts = wrapTextWithAnsi(field, width);
        row = parts.pop() || "";
        rows.push(...parts);
      }
      return [...rows, row];
    })
    .join("\n");
}
export function output(...args) {
  console.log(
    wrap(
      args
        .map((x) => (typeof x === "string" ? x : JSON.stringify(x, null, 2)))
        .join(" "),
    ),
  );
}
export function summary(w, prior) {
  const p = w.playback,
    b = w.billing;
  const rows = {
    career: [
      w.year +
        Math.floor(w.month / 12) +
        "/" +
        String((w.month % 12) + 1).padStart(2, "0"),
      w.role || "unemployed",
      "Personal $" + w.cash,
      "Skill " + w.meta.skill,
      "Acumen " + w.meta.acumen,
    ],
    lab: [
      ...Object.values(w.companies)
        .filter((c) => c.owned || c.id === w.work)
        .map((c) => c.name + " $" + c.cash),
      "Save " + w.checkpoint,
      (w.meta.months / 12).toFixed(2) + " lifetime years",
    ],
    team: Object.values(w.people).map(
      (person) => "@" + person.id + " " + person.name,
    ),
  };
  if (p && b) {
    rows.clock = [
      p.preview != null
        ? "Preview " + p.preview
        : p.paused
          ? "Paused"
          : "Running",
      p.auto ? "Auto" : "Manual",
      p.fast ? "Fast" : "Normal",
      b.remaining.toLocaleString("en-US") + " Auto tokens",
    ];
    rows.charges = [
      w.provider,
      b.confirmed
        ? "$" + b.usd.toFixed(9) + " confirmed"
        : "No confirmed charge",
      b.pending ? b.pending + " pending" : "",
      b.samples
        ? "$" + b.mean.toFixed(8) + " / Auto turn (" + b.samples + " confirmed)"
        : "",
    ];
    rows.reason = [p.reason];
  }
  return Object.fromEntries(
    Object.entries(rows).map(([k, v]) => [k, v.filter(Boolean).join(" · ")]),
  );
}
export function statusChanges(w, prior) {
  const before = prior?.stage === "play" ? summary(prior) : {};
  const lines = Object.entries(summary(w))
    .filter(([key, value]) => value && before[key] !== value)
    .map(([, value]) => value);
  if (!prior) lines[0] += " · Rev " + w.revision;
  return lines.join("\n");
}
