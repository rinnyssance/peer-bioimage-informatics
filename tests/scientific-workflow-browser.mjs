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
  await panel.getByText("Quantitative object review", { exact: true }).click();
  const review = panel.getByRole("region", { name: "Object measurements and corrections" });
  const overlay = review.getByRole("img", { name: "Interactive object overlay" });
  const rowButton = (id) => review.getByRole("button", { name: "Object " + String(id).padStart(3, "0"), exact: true });
  await overlay.click({ position: { x: 7, y: 7 } });
  assert.equal(await rowButton(1).getAttribute("aria-pressed"), "true");
  await rowButton(1).click();
  await review.getByRole("button", { name: "Mark uncertain" }).click();
  await review.getByRole("button", { name: "Clear uncertainty flag" }).waitFor();
  await review.getByRole("button", { name: "Exclude from statistics" }).click();
  await review.getByRole("button", { name: "Include in statistics" }).waitFor();
  await review.getByText("Statistics and filters", { exact: true }).click();
  await review.getByText("0 objects in the statistical sample.", { exact: false }).waitFor();
  await review.getByRole("button", { name: "Undo last correction" }).click();
  await review.getByText("1 objects in the statistical sample.", { exact: false }).waitFor();
  await review.getByLabel("Annotation tool").selectOption("split");
  await overlay.click({ position: { x: 8, y: 1 } });
  await overlay.click({ position: { x: 8, y: 14 } });
  await review.getByRole("button", { name: "Apply split with line" }).click();
  await rowButton(2).waitFor();
  await rowButton(2).click();
  assert.equal(await rowButton(2).getAttribute("aria-pressed"), "true");
  const labelDownload = page.waitForEvent("download");
  await review.getByRole("button", { name: "Export original and corrected labels" }).click();
  const labelExport = JSON.parse(await readFile(await (await labelDownload).path(), "utf8"));
  assert.equal(labelExport.raster_sha256, report.source.raster.sha256);
  assert.equal(labelExport.edits.at(-1).type, "split");
  assert.notEqual(labelExport.automatic, labelExport.corrected);
  assert.equal(Buffer.from(labelExport.automatic, "base64").readUInt32LE((6 * 16 + 6) * 4), 1);
  assert.equal(Buffer.from(labelExport.corrected, "base64").readUInt32LE((6 * 16 + 9) * 4), 2);
  const csvDownload = page.waitForEvent("download");
  await review.getByRole("button", { name: "Export object CSV" }).click();
  const csv = await readFile(await (await csvDownload).path(), "utf8");
  assert.match(csv, /"area_um2"/);
  assert.match(csv, /"nearest_neighbor_um"/);
  assert.match(csv, /"excluded"/);
  assert.equal(csv.split("\r\n").length, 3);
  await panel.getByText("Validation workspace", { exact: true }).click();
  const reference = panel.getByRole("img", { name: "Reference annotation image" });
  for (const [x, y] of [[5, 5], [11, 5], [11, 11], [5, 11]])
    await reference.click({ position: { x, y } });
  await panel.getByRole("button", { name: "Add reference polygon" }).click();
  await panel.getByLabel("Field annotation is complete").check();
  await panel.getByRole("button", { name: "Validate automatic segmentation" }).click();
  await panel.getByRole("img", { name: "Matched detections" }).waitFor();
  await panel.getByText("Research notebook", { exact: true }).click();
  await panel.getByLabel("Research question").fill("Does the automatic mask reproduce the fixture?");
  await panel.getByLabel("Label map", { exact: true }).selectOption("reference");
  const pngDownload = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Export label PNG" }).click();
  const pngBytes = [...await readFile(await (await pngDownload).path())];
  const labelPixels = await page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    return [...context.getImageData(6, 6, 1, 1).data];
  }, pngBytes);
  assert.deepEqual(labelPixels, [1, 0, 0, 255]);
  const scientificSession = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Export scientific session" }).click();
  const sessionPath = await (await scientificSession).path();
  const session = JSON.parse(await readFile(sessionPath, "utf8"));
  assert.equal(session.validation[0].metrics.tp, 1);
  assert.equal(session.validation[0].metrics.fp, 0);
  assert.equal(session.notebook["Research question"], "Does the automatic mask reproduce the fixture?");
  await panel.getByRole("button", { name: "Close workflow" }).click();
  await open();
  await ready();
  await panel.getByLabel("Restore session for this image").setInputFiles(sessionPath);
  await panel.getByText("Session rerun verified both original and corrected label checksums.").waitFor();
  await panel.getByRole("button", { name: "Close workflow" }).click();
  assert.equal(await panel.count(), 0);
  assert.equal(await page.getByRole("button", { name: "Scientific workflow", exact: true }).evaluate((button) =>
    document.activeElement === button), true);

  const groupingPng = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 80; canvas.height = 50;
    const context = canvas.getContext("2d");
    context.fillStyle = "#181818";
    context.fillRect(0, 0, 80, 50);
    context.fillStyle = "#ddd";
    for (const r of [[5, 5, 4, 4], [20, 5, 5, 5], [8, 25, 20, 4], [40, 25, 24, 4]]) context.fillRect(...r);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("#image-file").setInputFiles({
    name: "known-morphology-groups.png", mimeType: "image/png", buffer: Buffer.from(groupingPng, "base64"),
  });
  await page.waitForFunction(() => document.querySelector("#image-title")?.textContent === "known-morphology-groups.png");
  await open();
  await ready();
  assert.equal(await panel.getByText("Prepared specimen analysis profile", { exact: true }).count(), 0);
  await panel.getByText("Quantitative object review", { exact: true }).click();
  await panel.getByText("Exploratory morphology groups", { exact: true }).click();
  await panel.getByRole("button", { name: "Compute morphology groups" }).click();
  await panel.getByRole("img", { name: "Exploratory grouping scatterplot" }).waitFor();
  await panel.getByLabel("Color image overlay by group").check();
  await panel.getByLabel("Inspect grouped object").selectOption("1");
  assert.equal(await panel.getByRole("button", { name: "Object 001", exact: true }).getAttribute("aria-pressed"), "true");
  const groupDownload = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Export groups JSON" }).click();
  const groups = JSON.parse(await readFile(await (await groupDownload).path(), "utf8"));
  assert.deepEqual(groups.assignments.map(({ group }) => group), [1, 1, 2, 2]);
  assert.equal(groups.source.config.workflow, "objects");
  await panel.getByText("Feature evidence and labels", { exact: true }).click();
  const form = panel.getByRole("form", { name: "Record feature evidence" });
  await form.getByLabel("Annotation task", { exact: true }).selectOption("structure");
  await form.getByLabel("Evidence status", { exact: true }).selectOption("unknown");
  await form.getByLabel("Reviewer", { exact: true }).fill("Synthetic fixture verifier");
  await form.getByLabel("Independent specimen or acquisition group").fill("Fixture field A");
  await form.getByLabel("Evidence source or uncertainty").fill("Geometric fixture lacks a biological identity.");
  await form.getByRole("button", { name: "Record feature evidence" }).click();
  const evidenceDownload = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Export feature evidence JSON" }).click();
  const evidence = JSON.parse(await readFile(await (await evidenceDownload).path(), "utf8"));
  assert.equal(evidence.records[0].task, "structure");
  assert.equal(evidence.records[0].label, null);
  assert.match(evidence.records[0].source.raster_sha256, /^[0-9a-f]{64}$/);
  await panel.getByRole("button", { name: "Close workflow" }).click();

  const { specimens } = JSON.parse(await readFile(new URL("../assets/prepared-specimens.json", import.meta.url)));
  for (const { name, width, height } of specimens) {
    await page.locator('[data-view="specimens"]').click();
    await page.getByRole("button", { name: `Open ${name} in Workspace`, exact: true }).click();
    await page.waitForURL("**/#/workspace");
    assert.equal(await page.locator("#image-title").innerText(), name);
    await open();
    await ready();
    assert.match(await panel.getByRole("status").innerText(), new RegExp(width + " × " + height + " px"));
    const guide = panel.getByText("Prepared specimen analysis profile", { exact: true });
    await guide.waitFor();
    if (name === "Onion epidermis") {
      await guide.click();
      await panel.getByRole("button", { name: "Apply prepared field starting settings" }).click();
      await ready();
      assert.equal(await panel.getByLabel("Threshold", { exact: true }).inputValue(), "adaptive");
      const profileExport = page.waitForEvent("download");
      await panel.getByRole("button", { name: "Export workflow", exact: true }).click();
      const workflow = JSON.parse(await readFile(await (await profileExport).path(), "utf8"));
      assert.equal(workflow.starting_profile.id, "prepared-onion-epidermis");
      assert.equal(workflow.starting_profile.version, 1);
    }
    await panel.getByRole("button", { name: "Close workflow" }).click();
  }
  assert.deepEqual(faults, []);
  console.log("Scientific workflow UI, acquisition hashes, anisotropic area, linked object review, edits, undo, validation, PNG, session replay, grouping, evidence and all ten prepared profiles passed.");
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
