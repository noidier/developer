import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("http://127.0.0.1:4328/archive");
  await page.locator("article").first().waitFor();
  const latest = await page.locator("#groups option").allTextContents();
  const ranges = () => page.locator("#cards .range").allTextContents();
  await page.selectOption("#groups", "Controlled scenarios");
  await page.selectOption("#rank", "short");
  assert.match((await ranges())[0], /^5 years/);
  await page.fill("#max", "8");
  assert.equal((await ranges()).length, 2);
  await page.fill("#min", "6");
  assert.match((await ranges())[0], /^8 years/);
  await page.fill("#min", "5");
  await page.fill("#max", "");
  await page.selectOption("#rank", "long");
  assert.match((await ranges())[0], /^12 years/);
  await page.setViewportSize({ width: 1220, height: 1070 });
  await page.screenshot({ path: "screenshots/desktop.png" });
  await page.setViewportSize({ width: 390, height: 1410 });
  await page.screenshot({ path: "screenshots/phone.png" });
  await page.click("#all");
  await page.selectOption(
    "#groups",
    latest.find((x) => x.startsWith("OpenRouter")),
  );
  await page.fill("#search", "Research");
  for (const [width, height, name] of [
    [1220, 1040, "short"],
    [390, 900, "compact"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator("#shelf h1").click();
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.screenshot({ path: "screenshots/" + name + ".png" });
  }
  await page.setViewportSize({ width: 1190, height: 850 });
  await page
    .locator("article")
    .filter({ hasText: "Research to victory" })
    .getByText("Rewound 4 mo")
    .click();
  await page.getByText("Revision 10", { exact: true }).waitFor();
  await page.locator("nav button").nth(1).click();
  await page.screenshot({ path: "screenshots/rollback.png" });
  await page.selectOption("#events", "3");
  await page.getByText("Revision 4", { exact: true }).waitFor();
  await page.locator("nav button").first().click();
  await page.locator("#context summary").first().hover();
  await page.screenshot({ path: "screenshots/biography.png" });
} finally {
  await browser.close();
}
