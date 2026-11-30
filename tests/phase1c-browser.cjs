// Optional real-browser checks for records, scoped exports, guidance and display geometry.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");

function parseCSV(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" && !quoted) {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  const headers = rows.shift();
  return rows.map((values) =>
    Object.fromEntries(headers.map((key, i) => [key, values[i]])),
  );
}

(async () => {
  const repo = path.resolve(__dirname, ".."),
    dist = path.join(repo, "dist");
  const output =
    process.env.PEER_TEST_OUTPUT_DIR ||
    (await fs.mkdtemp(path.join(os.tmpdir(), "peer-phase1c-")));
  await fs.mkdir(output, { recursive: true });
  const mount = "/peer-bioimage-informatics/";
  const server = http.createServer(async (req, res) => {
    try {
      let url = decodeURIComponent(new URL(req.url, "http://local").pathname);
      if (url.startsWith(mount)) url = "/" + url.slice(mount.length);
      const file = path.resolve(
        dist,
        "." + (url === "/" ? "/index.html" : url),
      );
      if (!file.startsWith(dist + path.sep))
        throw new Error("Outside artifact");
      const data = await fs.readFile(file);
      res.writeHead(200, {
        "Content-Type":
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".css": "text/css",
            ".json": "application/json",
            ".png": "image/png",
            ".svg": "image/svg+xml",
            ".md": "text/plain",
          }[path.extname(file)] || "application/octet-stream",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PEER_CHROME_PATH
      ? { executablePath: process.env.PEER_CHROME_PATH }
      : {}),
  });
  const results = {
    passed: [],
    pageErrors: [],
    externalRequests: [],
    localLinksChecked: 0,
    viewports: [],
  };
  async function save(page, selector, filename) {
    const waiting = page.waitForEvent("download");
    await page.locator(selector).click();
    const file = path.join(output, filename);
    await (await waiting).saveAs(file);
    return fs.readFile(file, "utf8");
  }
  async function route(page, name) {
    await page.locator(`[data-view="${name}"]`).click();
    await page.locator("#" + name).waitFor({ state: "visible" });
  }
  try {
    for (const base of ["/", mount]) {
      const context = await browser.newContext({
        acceptDownloads: true,
        viewport: { width: 1440, height: 1050 },
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => results.pageErrors.push(error.message));
      page.on("request", (req) => {
        if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin)
          results.externalRequests.push(req.url());
      });
      page.on("dialog", (dialog) => dialog.accept());
      await page.goto(origin + base, { waitUntil: "networkidle" });
      await page.waitForFunction(
        () => document.querySelectorAll("#observation-rows tr").length === 10,
      );
      const prefix = base === "/" ? "root" : "project";
      const baseline = JSON.parse(
        await save(page, "#save-session", prefix + "-baseline.json"),
      );
      await route(page, "observations");
      assert.equal(
        await page.locator("#record-rows tr[data-measurement-id]").count(),
        10,
      );
      const selected = baseline.rows[0];
      await page.locator("#records-search").fill(selected.measurement_id);
      assert.deepEqual(
        await page
          .locator("#record-rows tr[data-measurement-id]")
          .evaluateAll((rows) => rows.map((row) => row.dataset.measurementId)),
        [selected.measurement_id],
      );
      const filtered = parseCSV(
        await save(page, "#export-records-visible", prefix + "-filtered.csv"),
      );
      assert.deepEqual(
        filtered.map((row) => row.measurement_id),
        [selected.measurement_id],
      );
      for (const field of [
        "sample_id",
        "image_id",
        "source",
        "notes",
        "x1_px",
        "distance_px",
        "calibration_reference",
      ])
        assert.equal(filtered[0][field], String(selected[field] ?? ""));
      assert.equal(
        parseCSV(await save(page, "#export-records-all", prefix + "-all.csv"))
          .length,
        10,
      );
      await page.locator("#record-rows .record-object").click();
      const inspector = page.locator("#observations .observation-detail");
      assert.match(await inspector.innerText(), /AI-prepared example/);
      assert.ok(
        (await inspector.innerText()).includes(selected.measurement_id),
      );
      assert.equal(
        parseCSV(
          await save(
            page,
            '#observations .observation-detail button:has-text("Export record")',
            prefix + "-selected.csv",
          ),
        )[0].measurement_id,
        selected.measurement_id,
      );
      await page.locator("#records-search").fill("no-matching-specimen-458");
      assert.match(
        await page.locator("#record-rows").innerText(),
        /No matching observations/,
      );
      assert.equal(
        await page.locator("#export-records-visible").isDisabled(),
        true,
      );
      await page.locator("#record-rows button").click();
      await page.locator("#records-type").selectOption("WIDTH");
      assert.equal(
        await page.locator("#record-rows tr[data-measurement-id]").count(),
        5,
      );
      await page.locator('[data-sort="distance_px"]').click();
      const asc = await page
        .locator("#record-rows tr[data-measurement-id]")
        .evaluateAll((rows) => rows.map((row) => row.dataset.measurementId));
      const expected = baseline.rows
        .filter((row) => row.measurement_type === "WIDTH")
        .sort((a, b) => a.distance_px - b.distance_px)
        .map((row) => row.measurement_id);
      assert.deepEqual(asc, expected);
      assert.deepEqual(
        parseCSV(
          await save(page, "#export-records-visible", prefix + "-sorted.csv"),
        ).map((row) => row.measurement_id),
        expected,
      );
      await page.locator('[data-sort="distance_px"]').click();
      assert.equal(
        await page
          .locator('[data-sort="distance_px"]')
          .locator("..")
          .getAttribute("aria-sort"),
        "descending",
      );
      await page.locator("#records-type").selectOption("");
      await page.locator("#records-origin").selectOption("USER_OBSERVATION");
      assert.match(
        await page.locator("#record-rows").innerText(),
        /No matching/,
      );
      await page.locator("#records-origin").selectOption("");
      await inspector.getByRole("button", { name: "Show on image" }).click();
      await page.locator("#workspace").waitFor({ state: "visible" });
      assert.equal(
        await page
          .locator("#inspector-tab-record")
          .getAttribute("aria-selected"),
        "true",
      );
      const afterInspection = JSON.parse(
        await save(page, "#save-session", prefix + "-after-inspection.json"),
      );
      assert.deepEqual(afterInspection.rows, baseline.rows);
      results.passed.push(
        prefix +
          ": record search/type/origin filtering, stable numeric sorting, raw-field selected/filtered/all export identity, selection without mutation",
      );

      // Raw view is the decoded source raster, not a screenshot of simulated data.
      await page.locator("#image-view-tab-original").click();
      const rawHash = await page
        .locator("#image-canvas")
        .evaluate(async (canvas) => {
          const pixels = canvas
            .getContext("2d")
            .getImageData(0, 0, canvas.width, canvas.height).data;
          return Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", pixels)),
            (byte) => byte.toString(16).padStart(2, "0"),
          ).join("");
        });
      assert.equal(rawHash, baseline.image.raster.sha256);
      assert.equal(await page.locator("#display-lines").isChecked(), false);
      await page.locator("#image-view-tab-original").focus();
      await page.keyboard.press("ArrowLeft");
      assert.equal(
        await page
          .locator("#image-view-tab-measurements")
          .getAttribute("aria-selected"),
        "true",
      );
      await page.locator("#zoom-in").click();
      await page.locator("#zoom-in").click();
      const beforePan = JSON.parse(
        await save(page, "#save-session", prefix + "-before-pan.json"),
      );
      await page.locator("#pan-tool").click();
      const box = await page.locator("#image-stage").boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width / 2 - 80,
        box.y + box.height / 2 - 60,
        { steps: 5 },
      );
      await page.mouse.up();
      const scroll = await page
        .locator("#image-stage")
        .evaluate((element) => [element.scrollLeft, element.scrollTop]);
      assert.ok(scroll[0] > 0 || scroll[1] > 0);
      const afterPan = JSON.parse(
        await save(page, "#save-session", prefix + "-after-pan.json"),
      );
      assert.deepEqual(afterPan.draft, beforePan.draft);
      assert.deepEqual(afterPan.rows, beforePan.rows);
      results.passed.push(
        prefix +
          ": keyboard view tabs and real scroll panning without adding endpoints or mutating observations",
      );

      await route(page, "measurements");
      await page.locator("#dataset-manual").click();
      await page.locator("#data-filter").fill(selected.cell_id);
      const paired = parseCSV(
        await save(page, "#export-data", prefix + "-pair-lines.csv"),
      );
      assert.deepEqual(
        paired.map((row) => row.measurement_id).sort(),
        baseline.rows
          .filter(
            (row) =>
              row.cell_id === selected.cell_id &&
              row.sample_id === selected.sample_id &&
              row.image_id === selected.image_id,
          )
          .map((row) => row.measurement_id)
          .sort(),
      );
      results.passed.push(
        prefix +
          ": paired dataset filtered export retains constituent line identities",
      );

      await route(page, "protocol");
      await page.locator("#protocol-document h2").first().waitFor();
      assert.equal(
        (await page.locator("#protocol-document ol li").count()) > 0,
        true,
      );
      await page.locator('#protocol a[href="#/sources"]').click();
      await page.locator("#credits-document table").first().waitFor();
      const links = await page
        .locator("#credits-document a[href], #credits-document img[src]")
        .evaluateAll((elements) =>
          elements.map((element) => element.href || element.src),
        );
      for (const link of [...new Set(links)].filter((url) =>
        url.startsWith(origin),
      )) {
        const response = await page.request.get(link);
        assert.equal(response.status(), 200, link);
        results.localLinksChecked++;
      }
      const readme = await page.request.get(origin + base + "README.md");
      for (const match of (await readme.text()).matchAll(
        /!?\[[^\]]*\]\(([^)]+)\)/g,
      )) {
        if (/^(?:https?:|#)/.test(match[1])) continue;
        const target = new URL(match[1], origin + base);
        assert.equal(
          (await page.request.get(target.href)).status(),
          200,
          target.href,
        );
        results.localLinksChecked++;
      }
      results.passed.push(
        prefix +
          ": structured guidance and credits; rendered documentation and root README local links resolve",
      );

      await route(page, "workspace");
      for (const width of [320, 390, 768, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const dark of [false, true]) {
          if (
            (await page
              .locator("body")
              .evaluate((body) => body.classList.contains("dark"))) !== dark
          )
            await page.locator("#theme").click();
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
            `overflow ${width} ${dark}`,
          );
          assert.equal(await page.locator("#pixel-size").isVisible(), true);
          assert.equal(await page.locator("#image-canvas").isVisible(), true);
          assert.equal(
            await page
              .getByRole("button", { name: "Segment active image" })
              .isEnabled(),
            true,
          );
          assert.equal(
            await page
              .getByRole("button", { name: /AI segmentation/i })
              .count(),
            0,
          );
          results.viewports.push({
            base,
            width,
            theme: dark ? "darkroom" : "ivory",
          });
        }
      }
      await page.setViewportSize({ width: 720, height: 500 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      // 720 CSS px also exercises the layout budget of a 1440 px viewport at 200% page zoom.
      results.passed.push(
        prefix +
          ": 320/390/768/1440/1920 widths in both themes and 720 CSS-pixel zoom-equivalent layout",
      );
      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.locator("#inspector-tab-measure").click();
      await page.locator("#pixel-size").fill("0.5");
      await page
        .locator("#calibration-source")
        .fill("Synthetic browser test scale");
      await page.locator("#apply-pixel-size").click();
      await page.locator(".coordinates-detail summary").click();
      for (const [id, value] of Object.entries({ x1: 0, y1: 0, x2: 3, y2: 4 }))
        await page.locator("#" + id).fill(String(value));
      await page.locator("#apply-points").click();
      await page
        .locator("#observer")
        .fill("AUTOMATED_TEST_NOT_A_RESEARCH_OBSERVATION");
      await page
        .locator("#notes")
        .fill("Synthetic test note\nwith a second line");
      await page.locator("#save-measurement").click();
      await page.locator("#pixel-size").fill("0.25");
      await page.locator("#apply-pixel-size").click();
      await route(page, "observations");
      await page
        .locator("#records-search")
        .fill("AUTOMATED_TEST_NOT_A_RESEARCH_OBSERVATION");
      await page.locator("#record-rows .record-object").click();
      assert.match(await inspector.innerText(), /0\.5 µm\/pixel/);
      assert.match(await inspector.innerText(), /2\.500 µm/);
      assert.match(await inspector.innerText(), /active scale differs/);
      const savedRow = parseCSV(
        await save(
          page,
          "#export-records-visible",
          prefix + "-historical-scale.csv",
        ),
      )[0];
      assert.equal(savedRow.distance_px, "5");
      assert.equal(savedRow.distance_um, "2.5");
      assert.equal(savedRow.um_per_px, "0.5");
      assert.equal(savedRow.notes, "Synthetic test note\nwith a second line");
      const emptySession = { ...baseline, rows: [] };
      await page.locator("#session-file").setInputFiles({
        name: "synthetic-empty-session.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(emptySession)),
      });
      await page.waitForFunction(
        () =>
          document.querySelectorAll("#observation-rows [data-remove]")
            .length === 0,
      );
      await route(page, "observations");
      await page.locator("#records-search").fill("");
      assert.match(
        await page.locator("#record-rows").innerText(),
        /No observations for this image yet/,
      );
      assert.equal(
        await page.locator("#export-records-all").isDisabled(),
        true,
      );
      results.passed.push(
        prefix +
          ": selected historical scale and multiline CSV notes preserved; valid empty session shows disabled exports and guidance",
      );
      await context.close();
    }
    const errorPage = await browser.newPage();
    await errorPage.route("**/research/collection/PROTOCOL.md", (route) =>
      route.fulfill({ status: 503, body: "Temporarily unavailable" }),
    );
    await errorPage.goto(origin + "/#/protocol", { waitUntil: "networkidle" });
    await errorPage.getByText("Unable to load this document.").waitFor();
    assert.match(
      await errorPage.locator("#protocol-document").innerText(),
      /Unable to load this document/,
    );
    assert.match(
      await errorPage.locator("#protocol-document a").getAttribute("href"),
      /research\/collection\/PROTOCOL\.md$/,
    );
    results.passed.push(
      "Document HTTP failure renders an explicit error and a direct source-file fallback",
    );
    await errorPage.close();
    assert.deepEqual(results.pageErrors, []);
    assert.deepEqual(results.externalRequests, []);
    await fs.writeFile(
      path.join(output, "phase1c-browser-results.json"),
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
