// Optional React integration regressions; the Phase 1A suite remains unchanged.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");

(async () => {
  const root = path.resolve(__dirname, ".."),
    dist = path.join(root, "dist");
  const output =
    process.env.PEER_TEST_OUTPUT_DIR ||
    (await fs.mkdtemp(path.join(os.tmpdir(), "peer-react-")));
  await fs.mkdir(output, { recursive: true });
  const mount = "/peer-bioimage-informatics/";
  const server = http.createServer(async (req, res) => {
    try {
      let pathname = decodeURIComponent(
        new URL(req.url, "http://local").pathname,
      );
      if (pathname.startsWith(mount))
        pathname = "/" + pathname.slice(mount.length);
      if (pathname === "/") pathname = "/index.html";
      const file = path.resolve(dist, "." + pathname);
      if (!file.startsWith(dist + path.sep))
        throw new Error("Outside artifact");
      const body = await fs.readFile(file);
      const type = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".json": "application/json",
        ".md": "text/plain",
      }[path.extname(file)];
      res.writeHead(200, {
        "Content-Type": type || "application/octet-stream",
      });
      res.end(body);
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
  const result = {
    passed: [],
    pageErrors: [],
    consoleErrors: [],
    externalRequests: [],
  };
  const profiles = JSON.parse(
    await fs.readFile(path.join(root, "assets/datasets.json"), "utf8"),
  ).profiles;
  async function pageAt(suffix) {
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 1100 },
      locale: "en-US",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => result.pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") result.consoleErrors.push(message.text());
    });
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (["http:", "https:"].includes(url.protocol) && url.origin !== origin)
        result.externalRequests.push(url.href);
    });
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(origin + suffix, { waitUntil: "networkidle" });
    await page.waitForFunction(
      () => document.querySelectorAll("#observation-rows tr").length === 10,
    );
    return { page, context };
  }
  async function view(page, id) {
    await page.locator(`[data-view="${id}"]`).click();
    await page.locator("#" + id).waitFor({ state: "visible" });
  }
  async function endpoints(page, values = [0, 0, 3, 4]) {
    if (
      !(await page
        .locator(".coordinates-detail")
        .evaluate((element) => element.open))
    )
      await page.locator(".coordinates-detail summary").click();
    for (let i = 0; i < 4; i++)
      await page
        .locator("#" + ["x1", "y1", "x2", "y2"][i])
        .fill(String(values[i]));
    await page.locator("#apply-points").click();
  }
  async function saved(page, id, name) {
    const waiting = page.waitForEvent("download");
    await page.locator("#" + id).click();
    const file = path.join(output, name);
    await (await waiting).saveAs(file);
    return file;
  }
  try {
    for (const base of ["/", mount]) {
      const { page, context } = await pageAt(base);
      assert.match(page.url(), /#\/workspace$/);
      assert.equal(
        await page
          .locator('[data-view="workspace"]')
          .getAttribute("aria-current"),
        "page",
      );
      const prefix = base === "/" ? "root" : "project";
      await page.locator("#observer").fill("REACT_MIGRATION_TEST");
      await page.locator("#notes").fill("Pending route preservation test");
      await endpoints(page);
      assert.equal(await page.locator("#distance-readout").innerText(), "5.00");
      await page.locator("#zoom-in").click();
      const zoomBeforeNavigation = await page
        .locator("#zoom-level")
        .innerText();
      assert.equal(await page.locator("#distance-readout").innerText(), "5.00");
      await view(page, "protocol");
      await page.waitForFunction(
        () =>
          document.querySelectorAll(
            "#protocol-document h1,#protocol-document h2",
          ).length > 0,
      );
      await view(page, "measurements");
      assert.equal(await page.locator("#data-table tbody tr").count(), 24);
      for (const feature of [
        "Cells_AreaShape_Area",
        "Nuclei_AreaShape_Area",
        "Nuclei_AreaShape_MajorAxisLength",
        "Nuclei_AreaShape_MinorAxisLength",
      ]) {
        await page.locator("#feature").selectOption(feature);
        const expected =
          profiles.reduce((sum, row) => sum + Number(row[feature]), 0) /
          profiles.length;
        assert.equal(
          await page
            .locator("#metrics .metric")
            .nth(1)
            .locator("strong")
            .innerText(),
          expected.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
        );
      }
      await page.locator("#data-filter").fill(profiles[0].Image_Metadata_Well);
      assert.ok((await page.locator("#data-table tbody tr").count()) < 24);
      const csv = await saved(page, "export-data", prefix + "-published.csv");
      // Phase 1C fixes F05: filtered export follows the visible rows; full export is explicit.
      assert.equal(
        (await fs.readFile(csv, "utf8")).trim().split(/\r?\n/).length,
        (await page.locator("#data-table tbody tr").count()) + 1,
      );
      const allCsv = await saved(
        page,
        "export-data-all",
        prefix + "-published-all.csv",
      );
      assert.equal(
        (await fs.readFile(allCsv, "utf8")).trim().split(/\r?\n/).length,
        25,
      );
      await view(page, "workspace");
      assert.equal(
        await page.locator("#zoom-level").innerText(),
        zoomBeforeNavigation,
      );
      assert.equal(
        await page.locator("#notes").inputValue(),
        "Pending route preservation test",
      );
      assert.equal(await page.locator("#x2").inputValue(), "3");
      assert.equal(await page.locator("#distance-readout").innerText(), "5.00");
      await page.goBack();
      await page.locator("#measurements").waitFor({ state: "visible" });
      await page.goForward();
      await page.locator("#workspace").waitFor({ state: "visible" });
      await page.screenshot({
        path: path.join(output, prefix + "-desktop.png"),
        fullPage: true,
      });
      await page.locator("#theme").click();
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForFunction(
        () => !document.getElementById("recover-draft").disabled,
      );
      assert.equal(
        await page
          .locator("body")
          .evaluate((element) => element.classList.contains("dark")),
        true,
      );
      const colors = await page.evaluate(() => ({
        background: getComputedStyle(document.body).backgroundColor,
        text: getComputedStyle(document.body).color,
        heading: getComputedStyle(document.getElementById("specimen-name"))
          .color,
      }));
      assert.deepEqual(colors, {
        background: "rgb(28, 29, 27)",
        text: "rgb(242, 235, 221)",
        heading: "rgb(242, 235, 221)",
      });
      await page.locator("#recover-draft").click();
      assert.equal(
        await page.locator("#notes").inputValue(),
        "Pending route preservation test",
      );
      assert.equal(await page.locator("#x2").inputValue(), "3");
      await page.locator("#save-measurement").click();
      assert.equal(await page.locator("#observation-rows tr").count(), 11);
      const firstID = await page
        .locator("#observation-rows tr")
        .first()
        .locator("[data-remove]")
        .getAttribute("data-remove");
      await page
        .locator("#observation-rows tr")
        .last()
        .locator("[data-remove]")
        .click();
      assert.equal(await page.locator("#observation-rows tr").count(), 10);
      assert.equal(
        await page
          .locator("#observation-rows tr")
          .first()
          .locator("[data-remove]")
          .getAttribute("data-remove"),
        firstID,
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("#integrity-status").scrollIntoViewIfNeeded();
      assert.equal(await page.locator("#integrity-status").isVisible(), true);
      await page.screenshot({
        path: path.join(output, prefix + "-mobile.png"),
        fullPage: true,
      });
      result.passed.push(
        prefix +
          ": routed state and history, four unchanged feature summaries, retained export scope, theme/recovery, stable record IDs, narrow-screen provenance",
      );
      await context.close();
    }
    {
      const { page, context } = await pageAt(mount + "#protocol");
      await page.locator("#protocol").waitFor({ state: "visible" });
      assert.match(page.url(), /#\/protocol$/);
      await page.reload({ waitUntil: "networkidle" });
      await page.locator("#protocol").waitFor({ state: "visible" });
      await view(page, "workspace");
      await endpoints(page);
      await page.locator("#save-measurement").focus();
      await page.keyboard.press("Space");
      await page.waitForFunction(() =>
        document
          .getElementById("notice")
          .textContent.includes("observer must be nonempty"),
      );
      assert.equal(await page.locator("#observation-rows tr").count(), 10);
      await page.locator("#observer").fill("KEYBOARD_TEST");
      await page.locator("#save-measurement").click();
      assert.equal(await page.locator("#observation-rows tr").count(), 11);
      const original = await saved(page, "save-session", "react-session.json");
      const before = await page.evaluate(
        () => document.getElementById("image-title").textContent,
      );
      await page.locator("#image-file").setInputFiles({
        name: "invalid.png",
        mimeType: "image/png",
        buffer: Buffer.from("not an image"),
      });
      await page.waitForFunction(() =>
        document
          .getElementById("notice")
          .textContent.startsWith("Unable to open image:"),
      );
      assert.equal(await page.locator("#observation-rows tr").count(), 11);
      assert.equal(await page.locator("#image-title").innerText(), before);
      await page.locator("#notes").fill("Keep these edits on cancel");
      page.removeAllListeners("dialog");
      page.once("dialog", (dialog) => dialog.dismiss());
      await page.locator("#session-file").setInputFiles(original);
      await page.locator("#restore-session").waitFor({ state: "visible" });
      await page.waitForFunction(
        () => !document.getElementById("restore-session").disabled,
      );
      assert.equal(
        await page.locator("#notes").inputValue(),
        "Keep these edits on cancel",
      );
      page.on("dialog", (dialog) => dialog.accept());
      await page.waitForFunction(() =>
        Object.keys(sessionStorage).some(
          (key) =>
            key.startsWith("peer-draft-v1:") &&
            JSON.parse(sessionStorage.getItem(key)).draft.form.notes ===
              "Keep these edits on cancel",
        ),
      );
      const previous = await page.evaluate(() =>
        Object.keys(sessionStorage)
          .filter((key) => key.startsWith("peer-draft-v1:"))
          .map((key) => sessionStorage.getItem(key)),
      );
      await page.evaluate(() => {
        Storage.prototype.setItem = function () {
          throw new DOMException(
            "Synthetic quota failure",
            "QuotaExceededError",
          );
        };
      });
      await page
        .locator("#notes")
        .fill("Still exportable despite storage failure");
      await page.waitForFunction(() =>
        document
          .getElementById("draft-status")
          .textContent.includes("could not save"),
      );
      assert.deepEqual(
        await page.evaluate(() =>
          Object.keys(sessionStorage)
            .filter((key) => key.startsWith("peer-draft-v1:"))
            .map((key) => sessionStorage.getItem(key)),
        ),
        previous,
      );
      const exported = JSON.parse(
        await fs.readFile(
          await saved(page, "save-session", "react-storage-failure.json"),
          "utf8",
        ),
      );
      assert.equal(
        exported.draft.form.notes,
        "Still exportable despite storage failure",
      );
      assert.equal(exported.rows.length, 11);
      await page.goto(origin + mount + "#/unrecognized", {
        waitUntil: "networkidle",
      });
      await page.locator("#workspace").waitFor({ state: "visible" });
      assert.equal(
        await page
          .locator('[data-view="workspace"]')
          .getAttribute("aria-current"),
        "page",
      );
      result.passed.push(
        "Legacy deep links, refresh, unknown routes, keyboard validation, invalid-file atomicity, cancel retention and storage-failure export",
      );
      await context.close();
    }
    assert.deepEqual(result.pageErrors, []);
    assert.deepEqual(result.consoleErrors, []);
    assert.deepEqual(result.externalRequests, []);
    await fs.writeFile(
      path.join(output, "react-browser-results.json"),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
