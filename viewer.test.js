import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { fresh, start, biography } from "./career.js";
test(
  "observer is read-only, follows saves, filters and fits mobile",
  { skip: !process.env.FP_LIVE },
  async (t) => {
    process.env.FP_DATA = mkdtempSync(join(tmpdir(), "fp-observer-"));
    const { write } = await import("./storage.js");
    const viewer = spawn(process.execPath, ["viewer.js"], {
      cwd: import.meta.dirname,
      env: { ...process.env, FP_VIEW: "14326" },
    });
    t.after(() => viewer.kill());
    await once(viewer.stdout, "data");
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e));
    await page.goto("http://127.0.0.1:14326");
    await page.getByText("Start in MCP chat").waitFor({ timeout: 5000 });
    const g = fresh();
    start(g, {
      goal: "Model the throughput of a robot assembly line",
      target: 2030,
      years: 20,
      mode: "standard",
    });
    for (const l of [
      "I worked on a farm",
      "My dad showed me ropes",
      "I checked my knots",
      "I am an apprentice",
    ])
      await biography(g, l);
    write(0, g);
    await page
      .getByText("Relay Works", { exact: true })
      .first()
      .waitFor({ timeout: 5000 });
    const client = new Client({ name: "observer-test", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["server.js"],
        cwd: import.meta.dirname,
        env: process.env,
      }),
    );
    t.after(() => client.close());
    const send = async (name, args) => {
      const r = await client.callTool({ name, arguments: args });
      assert.ok(!r.isError, r.content[0].text);
      return JSON.parse(r.content[0].text);
    };
    await send("fit", { project: "Square", observations: [0, 1, 4, 9, 16] });
    await send("career", { action: "advance", months: 2 });
    await page
      .getByText("Personal $1500", { exact: true })
      .waitFor({ timeout: 4000 });
    await page.getByText("Skill 1", { exact: true }).waitFor({ timeout: 4000 });
    await page
      .getByText("Revision 3", { exact: true })
      .waitFor({ timeout: 4000 });
    const death = await send("study", {
      units: 8,
      count: 10,
      interval: 2,
      service: 5,
      project: "leap",
    });
    assert.equal(death.monthsReverted, 2);
    await page
      .getByText("Revision 4", { exact: true })
      .waitFor({ timeout: 4000 });
    await page
      .getByText("Personal $500", { exact: true })
      .waitFor({ timeout: 4000 });
    await page
      .getByText("Lifetime 3 mo", { exact: true })
      .waitFor({ timeout: 4000 });
    await page
      .getByText("MCP verified", { exact: false })
      .waitFor({ timeout: 4000 });
    await page.getByText("Career", { exact: true }).click();
    await page.getByText("I checked my knots").waitFor({ timeout: 3000 });
    await page.setViewportSize({ width: 360, height: 740 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      360,
    );
    const saved = await send("save_replay", { title: "Browser check" });
    await page.click("#browse");
    await page.locator("#groups option").first().waitFor({ state: "attached" });
    assert.equal(await page.inputValue("#min"), "5");
    assert.equal(await page.locator('[data-id="' + saved.id + '"]').count(), 0);
    await page.click("#all");
    const card = page.locator('[data-id="' + saved.id + '"]');
    await card.getByText("Rewound 2 mo").waitFor({ timeout: 4000 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      360,
    );
    await card.locator(".line button").last().click();
    await page.getByText("4 / 4", { exact: true }).waitFor({ timeout: 4000 });
    await page.locator("#scrub").fill("0");
    await page
      .getByText("Revision 1", { exact: true })
      .waitFor({ timeout: 4000 });
    await page.click("#next");
    const detail = page.locator("#context details").first();
    await detail.waitFor({ timeout: 3000 });
    assert.equal(await detail.locator("p").isVisible(), false);
    await detail.locator("summary").hover();
    assert.equal(await detail.locator("p").isVisible(), true);
    await page.mouse.move(0, 0);
    assert.equal(await detail.locator("p").isVisible(), false);
    await detail.locator("summary").focus();
    await page.keyboard.press("Enter");
    assert.equal(await detail.locator("p").isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await detail.locator("p").isVisible(), false);
    await page
      .getByText("Revision 2", { exact: true })
      .waitFor({ timeout: 4000 });
    await page.click("#play");
    await page
      .getByText("Revision 3", { exact: true })
      .waitFor({ timeout: 4000 });
    await page.click("#play");
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("#position").textContent(), "3 / 4");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      360,
    );
    assert.equal((await send("inspect", {})).revision, 4);
    await page.click("#live");
    await page
      .getByText("Revision 4", { exact: true })
      .waitFor({ timeout: 4000 });
    assert.deepEqual(errors, []);
    assert.equal(
      (await fetch(page.url() + "state", { method: "POST" })).status,
      403,
    );
  },
);
