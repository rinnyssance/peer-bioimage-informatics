import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.PEER_CHROME_PATH,
});
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, strictPort: false },
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(10000);
const faults = [];
page.on("pageerror", (error) => faults.push(error.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const canvas = page.locator("#image-canvas");
const pixels = () => canvas.evaluate((c) => c.toDataURL());
async function checkAccessibility(theme) {
  const violations = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      })
    ).violations.map((v) => [
      v.id,
      v.nodes.length,
      v.nodes
        .slice(0, 8)
        .map((n) => [n.target, n.failureSummary.slice(0, 190)]),
    ]),
  );
  console.log(theme, JSON.stringify(violations));
  assert.deepEqual(violations, []);
}
try {
  await server.listen();
  await page.goto(server.resolvedUrls.local[0] + "#/specimens");
  await button("Open Onion epidermis in Workspace").click();
  await page.waitForURL("**/#/workspace");
  await page.waitForFunction(
    () => document.querySelector("#zoom-level")?.textContent !== "100%",
  );
  await page.waitForFunction(
    () => document.querySelector("#image-canvas")?.width > 300,
  );
  await page.evaluate(() => document.fonts.ready);
  if (process.env.AXE_PATH)
    await page.addScriptTag({ path: process.env.AXE_PATH });
  for (const theme of ["ivory", "darkroom"]) {
    if (theme === "darkroom") await page.locator("#theme").click();
    await page.evaluate(() => document.fonts.ready);
    if (process.argv[2] === "after")
      await page.screenshot({ path: "docs/ui/after-" + theme + ".png" });
    if (process.env.AXE_PATH) await checkAccessibility(theme);
  }
  const original = await pixels();
  const display = page.getByLabel("Intensity display");
  for (const name of ["Magma", "Viridis", "Cividis", "Grayscale"]) {
    await display.selectOption(name);
    await page.getByText(name + " · display only", { exact: true }).waitFor();
    assert.notEqual(await pixels(), original);
  }
  await display.selectOption("");
  await page
    .locator(".canvas-mode-label")
    .getByText("Original coordinates")
    .waitFor();
  assert.equal(await pixels(), original);
  await button("Quick start").focus();
  await page.keyboard.press("Enter");
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await button("Quick start").click();
  await button("Guide me through onion epidermis").click();
  await button("End guide").waitFor();
  await page.locator(".coordinates-detail summary").click();
  for (const [id, value] of Object.entries({
    x1: 100,
    y1: 100,
    x2: 130,
    y2: 140,
  }))
    await page.locator("#" + id).fill(String(value));
  await page.locator("#apply-points").click();
  const distance = page.locator("#distance-readout");
  assert.equal(Number(await distance.textContent()), 50);
  await display.selectOption("Magma");
  await page.getByText("Magma · display only", { exact: true }).waitFor();
  assert.equal(Number(await distance.textContent()), 50);
  assert.equal(await page.locator("#distance-unit").textContent(), "px");
  await page.locator("#observer").fill("Guide test");
  await page.locator("#notes").fill("Review wall endpoints");
  await button("Save measurement").click();
  await page
    .locator(".session-tip")
    .getByText(/Review your row/)
    .waitFor();
  for (const id of ["download-csv", "save-session"]) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#" + id).click(),
    ]);
    assert.equal(await download.failure(), null);
  }
  await button("End guide").click();
  for (const width of [810, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const excess = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    console.log("Horizontal overflow", width, excess);
    assert.ok(excess <= 1);
  }
  if (process.env.AXE_PATH) {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const route of [
      "live",
      "specimens",
      "measurements",
      "observations",
      "creative",
      "sketchbook",
      "protocol",
      "sources",
      "export",
      "feedback",
    ]) {
      await page.evaluate((route) => {
        location.hash = "#/" + route;
      }, route);
      await page.waitForTimeout(400);
      for (const theme of ["darkroom", "ivory"]) {
        await checkAccessibility(route + " " + theme);
        await page.locator("#theme").click();
        await page.waitForFunction(
          (dark) => document.body.classList.contains("dark") === dark,
          theme === "ivory",
        );
      }
    }
  }
  assert.deepEqual(faults, []);
  console.log("Precision checks passed");
} finally {
  await server.close();
  await browser.close();
}
