import { generate } from "./model.js";
export async function propose(w, line, commands) {
  if (!w) {
    const args = await generate(
      'Extract a game setup as JSON {"goal":"the ambition","target":year,"years":duration,"mode":"standard"}. Mode may be easy, standard or hard. Default standard. Return 0 for missing numbers.',
      line,
      true,
      "setup",
    );
    return { name: "start", args };
  }
  if (!["play", "won"].includes(w.stage))
    return { name: "bio", args: { text: line } };
  const selection = await generate(
    'Route this player request to one listed MCP tool. Reply only as JSON {"name":"tool name","args":{}}. Include action inside args when required. Use inspect if ambiguous. Use text for speech verbatim. IDs are strings. Never guess missing information.',
    {
      commands,
      people: Object.keys(w.people),
      companies: Object.keys(w.companies),
      room: w.room,
      player: line,
    },
    true,
    "route",
  );
  if (selection.name === "chat") selection.args.text = line;
  return selection;
}
