import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.PEER_CHROME_PATH && { executablePath: process.env.PEER_CHROME_PATH }),
  });
  const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
  page.setDefaultTimeout(15_000);
  page.on("dialog", (dialog) => dialog.accept());
  const faults = [];
  page.on("pageerror", (error) => faults.push(error.message));
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port + "/#/workspace");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const context = canvas.getContext("2d");
    context.fillStyle = "rgb(20,20,20)";
    context.fillRect(0, 0, 16, 16);
    context.fillStyle = "rgb(200,200,200)";
    context.fillRect(5, 5, 6, 6);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("#image-file").setInputFiles({
    name: "synthetic-boundary.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  const panel = page.getByRole("region", { name: "Scientific workflow" });
  const open = () => page.getByRole("button", { name: "Scientific workflow", exact: true }).click();
  const ready = async () => {
    try {
      await panel.getByRole("button", { name: "Export methods and results JSON" }).waitFor({ timeout: 20_000 });
    } catch (error) {
      const status = await panel.getByRole("status").allTextContents();
      throw new Error("Scientific workflow did not finish: " + status.join(" "), { cause: error });
    }
  };
  await open();
  await ready();
  await panel.getByLabel("Preset").selectOption("rim");
  await panel.getByLabel("Threshold", { exact: true }).selectOption("manual");
  await panel.getByText("Advanced parameters", { exact: true }).click();
  await panel.getByLabel("Gaussian σ (px)").fill("0");
  await panel.getByLabel("Boundary band radius (px)").fill("1");
  await panel.getByLabel("Scale source").selectOption("axes");
  await panel.getByLabel("Horizontal pixel size").fill("0.5");
  await panel.getByLabel("Vertical pixel size").fill("0.25");
  await panel.getByLabel("Calibration evidence and microscope configuration").fill("Synthetic fixture");
  await ready();
  const resultDownload = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Export methods and results JSON" }).click();
  const report = JSON.parse(await readFile(await (await resultDownload).path(), "utf8"));
  assert.equal(report.candidate_count, 1);
  assert.equal(report.area_px2, 48);
  assert.equal(report.area_um2, 6);
  assert.equal(report.mean_dn, 95);
  assert.match(report.source.raster.sha256, /^[a-f0-9]{64}$/);
  assert.equal(report.calibration.raster_sha256, report.source.raster.sha256);
  await panel.getByLabel("Compare with original").selectOption("Eroded mask");
  await panel.getByRole("img", { name: "Eroded mask" }).waitFor();
  await panel.getByRole("button", { name: "Close workflow" }).click();
  assert.equal(await panel.count(), 0);
  assert.equal(await page.getByRole("button", { name: "Scientific workflow", exact: true }).evaluate((button) =>
    document.activeElement === button), true);

  const { specimens } = JSON.parse(await readFile(new URL("../assets/prepared-specimens.json", import.meta.url)));
  for (const { name, width, height } of specimens) {
    await page.locator('[data-view="specimens"]').click();
    await page.getByRole("button", { name: `Open ${name} in Workspace`, exact: true }).click();
    await page.waitForURL("**/#/workspace");
    assert.equal(await page.locator("#image-title").innerText(), name);
    await open();
    await ready();
    assert.match(await panel.getByRole("status").innerText(), new RegExp(width + " × " + height + " px"));
    await panel.getByRole("button", { name: "Close workflow" }).click();
  }
  assert.deepEqual(faults, []);
  console.log("Scientific workflow UI, acquisition hashes, anisotropic area, methods download and all ten prepared rasters passed.");
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
