import { userInfo } from "node:os";
import { join } from "node:path";
import {
  mkdirSync,
  readFileSync,
  appendFileSync,
  existsSync,
  openSync,
  closeSync,
  constants,
} from "node:fs";
import { check } from "./career.js";

// Use OS identity, never model output, a chat name or an MCP argument.
export function memoryStore(root, account) {
  const owner =
    account.uid === 501 &&
    account.username === "noidier" &&
    account.homedir === "/Users/noidier";
  const shared = join(root, "memory.md");
  const personal = join(account.homedir, ".first-principles", "memory.md");
  const file = owner ? shared : personal;
  const scope = owner ? "shared" : "private";
  function entries(path, kind) {
    if (process.env.FP_SYNTHETIC === "1") return [];
    if (!existsSync(path)) return [];
    return readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => line.startsWith("- "))
      .flatMap((line) => {
        try {
          const item = JSON.parse(line.slice(2));
          return item.kind === kind && typeof item.feedback === "string"
            ? [item.feedback.slice(0, 500)]
            : [];
        } catch {
          return [];
        }
      })
      .slice(-4);
  }
  return {
    scope,
    file,
    read(kind) {
      return {
        shared: entries(shared, kind),
        personal: owner ? [] : entries(personal, kind),
      };
    },
    record(receipt, text) {
      check(receipt?.escalated && receipt.id, "Select a flagged result.");
      check(
        typeof text === "string" && text.trim() && text.length <= 500,
        "Enter 1–500 characters of feedback.",
      );
      if (!owner)
        mkdirSync(join(account.homedir, ".first-principles"), {
          recursive: true,
          mode: 0o700,
        });
      const fd = openSync(
        file,
        constants.O_CREAT |
          constants.O_APPEND |
          constants.O_WRONLY |
          constants.O_NOFOLLOW,
        owner ? 0o644 : 0o600,
      );
      try {
        appendFileSync(
          fd,
          "- " +
            JSON.stringify({
              date: new Date().toISOString(),
              id: receipt.id,
              kind: receipt.kind,
              feedback: text.trim(),
            }) +
            "\n",
        );
      } finally {
        closeSync(fd);
      }
      return { scope, id: receipt.id };
    },
  };
}
export const account = userInfo();
export const memory = memoryStore(import.meta.dirname, account);
