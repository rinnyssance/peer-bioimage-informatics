const assert = require("node:assert/strict");
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs/promises");
const path = require("node:path");

async function run() {
  const output =
    process.env.PEER_TEST_OUTPUT_DIR ||
    (await fs.mkdtemp(
      path.join(require("node:os").tmpdir(), "peer-workstation-"),
    ));
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    ...(process.env.PEER_CHROME_PATH
      ? { executablePath: process.env.PEER_CHROME_PATH }
      : {}),
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const errors = [];
    page.on("pageerror", (error) => {
      errors.push(error.message);
      console.error(error);
    });
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto("http://127.0.0.1:4173/#/workspace");
    await page
      .waitForFunction(
        () =>
          document.querySelectorAll("#observation-rows [data-remove]")
            .length === 10,
      )
      .catch(async (error) => {
        console.error((await page.locator("body").innerText()).slice(0, 1700));
        throw error;
      });
    const exportSession = async () => {
      const waiting = page.waitForEvent("download");
      await page.locator("#save-session").click();
      return JSON.parse(
        await fs.readFile(await (await waiting).path(), "utf8"),
      );
    };
    await page.locator("#pixel-size").fill("0.5");
    await page
      .locator("#calibration-source")
      .fill("Automated calibration provenance test");
    await page.locator("#apply-pixel-size").click();
    const original = await exportSession();
    await page.locator(".image-adjustments > summary").click();
    await page.getByRole("button", { name: "Invert", exact: true }).click();
    await page.getByRole("button", { name: "Undo adjustment" }).click();
    assert.equal(
      await page
        .getByRole("button", { name: "Invert", exact: true })
        .getAttribute("aria-pressed"),
      "false",
    );
    await page.getByRole("button", { name: "Redo adjustment" }).click();
    await page.getByLabel("Compare", { exact: true }).selectOption("split");
    const derivativeDownload = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export derivative and recipe" })
      .click();
    const derivative = JSON.parse(
      await fs.readFile(await (await derivativeDownload).path(), "utf8"),
    );
    assert.equal(derivative.source_sha256, original.image.encoded_sha256);
    assert.notEqual(derivative.sha256, derivative.source_sha256);
    assert.equal(derivative.recipe.invert, true);
    const start = performance.now();
    await page
      .getByRole("button", { name: "Save to Library", exact: true })
      .click();
    const dialog = page.locator("dialog[open]");
    await dialog
      .getByLabel("Name", { exact: true })
      .fill("ExampleHuman — preserved session");
    await dialog
      .getByLabel("Collection", { exact: true })
      .fill("Public references");
    await dialog.getByLabel("Tags (comma separated)").fill("DAPI, round-trip");
    await dialog
      .getByRole("button", { name: "Save specimen", exact: true })
      .click();
    await dialog.waitFor({ state: "hidden" });
    const saveMs = performance.now() - start;
    await page.locator('[data-view="specimens"]').click();
    await page.reload();
    await page.getByRole("searchbox").fill("round-trip");
    const card = page.locator(".library-cards article");
    await card
      .getByRole("heading", { name: "ExampleHuman — preserved session" })
      .waitFor();
    assert.equal(await card.count(), 1);
    const tile = card.getByRole("button", {
      name: "Preview image",
      exact: true,
    });
    await tile.locator("img").evaluate((img) => img.decode());
    assert.equal(
      await card.getByRole("button", { name: "Rename", exact: true }).count(),
      0,
    );
    await card
      .getByRole("button", { name: "Preview image", exact: true })
      .click();
    const preview = page.getByRole("dialog", { name: "Image preview" });
    await preview.getByText(/512 × 512 px/).waitFor();
    assert.match(new URL(page.url()).hash, /specimens/);
    await preview.getByRole("button", { name: "Close Image preview" }).click();
    await card
      .getByLabel("More actions for ExampleHuman — preserved session")
      .press("Enter");
    await card.getByRole("button", { name: "Rename", exact: true }).click();
    const rename = page.getByRole("dialog", { name: "Rename Library entry" });
    await rename
      .getByLabel("Name", { exact: true })
      .fill("Renamed DAPI reference");
    await rename
      .getByRole("button", { name: "Save name", exact: true })
      .click();
    await rename.waitFor({ state: "hidden" });
    await page.reload();
    await card
      .getByRole("heading", { name: "Renamed DAPI reference" })
      .waitFor();
    assert.equal(await card.count(), 1);
    await page.screenshot({ path: path.join(output, "library-ivory.png") });
    const openStart = performance.now();
    await card
      .getByRole("button", { name: "Open specimen", exact: true })
      .click();
    await page.waitForURL("**/#/workspace");
    const openMs = performance.now() - openStart;
    const restored = await exportSession();
    assert.equal(restored.image.encoded_sha256, original.image.encoded_sha256);
    assert.deepEqual(restored.image.raster, original.image.raster);
    assert.deepEqual(restored.rows, original.rows);
    assert.deepEqual(restored.reference, original.reference);
    assert.equal(restored.scale, original.scale);
    assert.equal(restored.display_recipe.invert, true);
    for (const [width, height] of [
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollHeight > innerHeight,
        ),
        false,
      );
      const stage = await page.locator("#image-stage").boundingBox();
      assert.ok(stage && stage.height >= 215);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      document.querySelector(".workspace-results").scrollTop = 0;
      document.querySelector(".inspector").scrollTop = 0;
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: path.join(output, "workspace-ivory.png") });
    await page.locator("#theme").click();
    await page.screenshot({
      path: path.join(output, "workspace-darkroom.png"),
    });
    await page.getByRole("button", { name: "Segment active image" }).click();
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.equal(await page.locator("#image-canvas").isVisible(), false);
    await page.locator(".workspace-seg-stage #workspace-seg-canvas").waitFor();
    await page.locator("#workspace-seg-run").click();
    await page.waitForFunction(
      () =>
        document.querySelector("#workspace-seg-status")?.textContent ===
        "COMPLETE",
      { timeout: 90000 },
    );
    const waiting = page.waitForEvent("download");
    await page.locator("#workspace-seg-export").click();
    const result = JSON.parse(
      await fs.readFile(await (await waiting).path(), "utf8"),
    );
    assert.equal(result.source.original_sha256, original.image.encoded_sha256);
    assert.equal(result.calibration.um_per_px, original.scale);
    assert.equal(result.source.metadata.input, "original");
    assert.ok(result.result.count > 0);
    await page.getByText("Candidate analytics", { exact: true }).click();
    await page.getByText("Area variation and review", { exact: true }).click();
    const scatter = page.getByRole("img", {
      name: /Candidate area versus circularity/,
    });
    assert.ok((await scatter.locator("circle").count()) > 0);
    await scatter.locator("circle").last().click();
    await page.locator("#workspace-seg-cell-details").waitFor();
    await page.getByRole("button", { name: "Return to measurements" }).click();
    assert.equal(await page.locator("#image-canvas").isVisible(), true);
    assert.equal(
      await page.locator("#workspace-seg-canvas").isVisible(),
      false,
    );
    assert.equal(
      await page.locator("#observation-rows [data-remove]").count(),
      original.rows.length,
    );
    await page.getByRole("button", { name: "Segment active image" }).click();
    await page.locator("#workspace-seg-count").waitFor();
    await page.screenshot({
      path: path.join(output, "workspace-segmentation-darkroom.png"),
    });
    assert.deepEqual(errors, []);
    const evidence = {
      source: "CellProfiler ExampleHuman credited microscopy image",
      measurementsPreserved: restored.rows.length,
      originalHashPreserved: true,
      calibrationPreserved: true,
      segmentationCandidateCount: result.result.count,
      librarySaveInteractionMs: Math.round(saveMs),
      libraryReopenInteractionMs: Math.round(openMs),
      engineProcessingMs: Math.round(result.result.elapsed_processing_s * 1000),
      pageErrors: errors,
    };
    await fs.writeFile(
      path.join(output, "browser-results.json"),
      JSON.stringify(evidence, null, 2),
    );
    console.log(evidence, output);
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
