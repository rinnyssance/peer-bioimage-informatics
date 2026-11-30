// Real microscopy acceptance test. No mocked segmentation or geometric stand-ins.

const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");

const fs = require("node:fs/promises"),
  path = require("node:path"),
  http = require("node:http"),
  os = require("node:os"),
  assert = require("node:assert/strict"),
  { spawn, execFileSync } = require("node:child_process");

(async () => {
  const root = path.resolve(__dirname, ".."),
    dist = path.join(root, "dist");

  const out =
    process.env.PEER_TEST_OUTPUT_DIR ||
    (await fs.mkdtemp(path.join(os.tmpdir(), "peer-boundary-")));

  await fs.mkdir(out, { recursive: true });

  const results = {
    passed: [],

    pageErrors: [],

    externalRequests: [],

    realMicroscopy: true,

    syntheticInput: false,
  };

  let ownedAPI, server, browser, page;

  const deadline = setTimeout(() => {
    console.error("Boundary acceptance deadline");

    process.exit(1);
  }, 240000);

  deadline.unref();

  try {
    try {
      await fetch("http://127.0.0.1:4174/health", {
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      ownedAPI = spawn(
        process.env.PEER_PYTHON_PATH || "python",

        ["-u", "local_engine/server.py"],

        { cwd: root, stdio: "ignore", windowsHide: true },
      );
    }

    for (let n = 0; n < 40; n++) {
      try {
        const r = await fetch("http://127.0.0.1:4174/health");

        if (r.ok) break;
      } catch {}

      await new Promise((r) => setTimeout(r, 250));
    }

    let origin = process.env.PEER_BOUNDARY_URL;

    if (!origin) {
      server = http.createServer(async (req, res) => {
        try {
          let p = new URL(req.url, "http://local").pathname.replace(
            /^\/peer-bioimage-informatics\//,

            "/",
          );

          const f = path.resolve(dist, "." + (p === "/" ? "/index.html" : p));

          if (!f.startsWith(dist + path.sep)) throw Error();

          res.setHeader(
            "Content-Type",

            {
              ".html": "text/html",

              ".js": "text/javascript",

              ".css": "text/css",

              ".png": "image/png",

              ".svg": "image/svg+xml",

              ".json": "application/json",
            }[path.extname(f)] || "application/octet-stream",
          );

          res.end(await fs.readFile(f));
        } catch {
          res.writeHead(404);

          res.end();
        }
      });

      await new Promise((resolve, reject) => {
        server.once("error", reject);

        server.listen(4173, "127.0.0.1", resolve);
      });

      origin = "http://127.0.0.1:4173";
    }

    const denied = await fetch("http://127.0.0.1:4174/segment", {
      method: "POST",

      headers: {
        Origin: "https://untrusted.example",

        "Content-Type": "application/json",
      },

      body: "{}",
    });

    assert.equal(denied.status, 403);

    browser = await chromium.launch({
      headless: true,

      ...(process.env.PEER_CHROME_PATH
        ? { executablePath: process.env.PEER_CHROME_PATH }
        : {}),
    });

    const context = await browser.newContext({
      acceptDownloads: true,

      viewport: { width: 1440, height: 1000 },

      recordVideo: {
        dir: path.join(out, "screen-recording"),

        size: { width: 1440, height: 1000 },
      },
    });

    page = await context.newPage();

    page.setDefaultTimeout(30000);

    page.on("pageerror", (e) => results.pageErrors.push(e.message));

    page.on("request", (r) => {
      if (
        /^https?:/.test(r.url()) &&
        !r.url().startsWith(origin) &&
        !r.url().startsWith("http://127.0.0.1:4174")
      )
        results.externalRequests.push(r.url());
    });

    await page.goto(origin + "/#/live");

    await page.locator("#peer-build").waitFor();

    assert.ok(
      (await page.locator("#peer-build").innerText()).includes(
        "Peer Local · v0.2.0",
      ),
    );

    await page.locator("#live-mode-segmentation").click();
    await page.locator("#segment-source").selectOption("snapshot");
    await page.locator("#seg-health").click();

    await page.waitForFunction(() =>
      document

        .querySelector("#seg-health-status")

        .textContent.includes("peer-watershed"),
    );

    console.log(
      "Microscopy: loading real CTC image and invoking real Python engine",
    );

    await page.locator("#seg-example").click();

    await page.waitForFunction(
      () => !document.querySelector("#seg-run").disabled,
    );

    await page.locator("#seg-run").click();

    await page.waitForFunction(
      () => document.querySelector("#seg-status").textContent === "COMPLETE",
    );

    assert.equal(await page.locator("#seg-error").count(), 0);

    assert.ok(
      Number((await page.locator("#seg-count").textContent()).split(" ")[0]) >
        0,
    );

    const getBundle = async (name) => {
      const wait = page.waitForEvent("download");

      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      await page.locator("#seg-export").click();

      const d = await wait;

      await d.saveAs(path.join(out, name));
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));

      return JSON.parse(await fs.readFile(path.join(out, name), "utf8"));
    };

    const ctc = await getBundle("ctc-instance-result.json");

    assert.equal(ctc.result.width, 1024);

    assert.equal(ctc.result.height, 1024);

    assert.equal(ctc.calibration, null);

    assert.ok(ctc.source.metadata.license === "CC-BY-4.0");

    assert.ok(ctc.result.cells.every((c) => c.review.length));

    for (const view of [
      "original",

      "preprocessed",

      "threshold",

      "boundaries",

      "masks",

      "overlay",
    ]) {
      await page.locator("#seg-view").selectOption(view);

      await page.locator("#seg-canvas").scrollIntoViewIfNeeded();

      await page.waitForTimeout(300);

      await page

        .locator("#live")

        .screenshot({ path: path.join(out, `ctc-${view}.png`) });
    }

    await page.locator("#seg-selected").selectOption("1");

    await page.locator("#seg-cell-details").waitFor();

    // A click uses the rendered canvas pixel grid, independent of CSS scale.

    const target =
      ctc.result.cells.find((c) => c.id === 2) || ctc.result.cells[0];

    const box = await page.locator("#seg-canvas").boundingBox();

    await page.mouse.click(
      box.x +
        (box.width -
          ctc.result.width *
            Math.min(
              box.width / ctc.result.width,
              box.height / ctc.result.height,
            )) /
          2 +
        target.x_px *
          Math.min(
            box.width / ctc.result.width,
            box.height / ctc.result.height,
          ),

      box.y +
        (box.height -
          ctc.result.height *
            Math.min(
              box.width / ctc.result.width,
              box.height / ctc.result.height,
            )) /
          2 +
        target.y_px *
          Math.min(
            box.width / ctc.result.width,
            box.height / ctc.result.height,
          ),
    );

    assert.ok(
      (await page.locator("#seg-cell-details").textContent()).includes(
        `candidate ${target.id}`,
      ),
    );

    await page.locator("#lab-controls-tab").click();
    await page.locator("#seg-opacity").fill("0.35");

    await page

      .locator("#live")

      .screenshot({ path: path.join(out, "ctc-selected.png") });

    await page.locator("#theme").click();

    await page

      .locator("#live")

      .screenshot({ path: path.join(out, "ctc-darkroom.png") });

    results.passed.push(
      "real licensed microscopy: Python masks, all six views, cell IDs, canvas selection, opacity, Ivory/Darkroom",
    );

    page.on("dialog", (d) => d.accept());

    if (process.env.PEER_PRIVATE_MICROSCOPY_IMAGE) {
      await page

        .locator("#seg-file")

        .setInputFiles(process.env.PEER_PRIVATE_MICROSCOPY_IMAGE);

      await page

        .getByText("Watershed parameters and physical scale", { exact: true })

        .click();

      await page.locator("#seg-preset").selectOption("interiors");

      await page.locator("#seg-run").click();

      await page.waitForFunction(
        () => document.querySelector("#seg-status").textContent === "COMPLETE",
      );

      const actual = await getBundle("actual-instance-result.json");

      assert.ok(actual.result.count > 0);

      assert.equal(actual.result.width, 640);

      assert.equal(actual.result.height, 480);

      await page.locator("#seg-opacity").fill("0.85");

      for (const view of [
        "original",

        "preprocessed",

        "threshold",

        "boundaries",

        "masks",

        "overlay",
      ]) {
        await page.locator("#seg-view").selectOption(view);

        await page.waitForTimeout(250);

        await page

          .locator("#live")

          .screenshot({ path: path.join(out, `actual-${view}.png`) });
      }

      assert.equal(
        await page.locator(".lab-candidate-table:visible tbody tr").count(),
        actual.result.count,
      );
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
        assert.ok(await page.locator("#seg-run").isVisible());
        for (const theme of ["ivory", "darkroom"]) {
          const dark = await page.evaluate(() =>
            document.body.classList.contains("dark"),
          );
          if (dark !== (theme === "darkroom"))
            await page.locator("#theme").click();
          await page.waitForTimeout(350);
          await page.screenshot({
            path: path.join(out, `dense-${width}x${height}-${theme}.png`),
          });
        }
      }
      results.dense_candidates = actual.result.count;
      results.passed.push(
        "actual user microscope frame: unchanged 640×480 grid, separate interior masks, real rendered boundaries",
      );
    }

    if (process.env.PEER_MICROSCOPY_DIR) {
      console.log(
        "Microscopy: analysing re-encoded real recorded CTC sequence",
      );

      const video = process.env.PEER_MICROSCOPY_VIDEO;

      if (!video)
        throw Error("Provide an encoded recorded microscopy sequence");

      await fs.copyFile(video, path.join(out, "ctc-recorded-sequence.webm"));

      await page.locator("#live-mode-tracking").click();
      await page.locator("#live-mode-tracking").click();
      await page
        .getByText("Detection and association settings", { exact: true })
        .click();
      assert.equal(await page.locator(".seg-image-stage:visible").count(), 0);
      await page.locator("#tracking-source").selectOption("file");

      await page.locator("#tracking-file").setInputFiles(video);

      await page.locator("#tracking-polarity").selectOption("bright");

      await page.locator("#tracking-minArea").fill("100");

      await page.locator("#tracking-threshold").fill("70");

      await page.locator("#tracking-maxArea").fill("30000");

      await page.waitForFunction(
        () => !document.querySelector("#tracking-start").disabled,
      );

      await page.locator("#live-mode-tracking").click();
      await page.locator("#tracking-start").click();

      await page.waitForFunction(
        () =>
          document.querySelector("#tracking-status").textContent === "STOPPED",
      );

      assert.equal(await page.locator("#tracking-error").count(), 0);

      assert.ok(
        (await page.locator("#tracking-engine").textContent()).includes(
          "OpenCV 4.12",
        ),
      );

      const wait = page.waitForEvent("download");

      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      await page.locator("#tracking-json").click();

      const d = await wait;

      await d.saveAs(path.join(out, "ctc-tracking.json"));
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));

      const tracked = JSON.parse(
        await fs.readFile(path.join(out, "ctc-tracking.json"), "utf8"),
      );

      assert.ok(tracked.frames.length >= 5);

      assert.ok(tracked.rows.some((r) => r.status === "matched"));

      assert.ok(
        tracked.frames.every((f) => f.processing_diagnostics.raw_contours >= 0),
      );

      await page.locator("#tracking-heading").scrollIntoViewIfNeeded();

      await page

        .locator(".tracking-panel")

        .screenshot({ path: path.join(out, "ctc-tracking-pipeline.png") });

      results.passed.push(
        "real recorded CTC sequence: OpenCV initialization, real frames/contours, tentative temporal IDs and trajectory export",
      );
    }

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });

      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),

        false,
      );
    }

    results.passed.push(
      "responsive at 320/390/768/1440; unapproved API origin denied",
    );

    assert.deepEqual(results.pageErrors, []);

    assert.deepEqual(results.externalRequests, []);

    const video = page.video();

    await context.close();

    await video.saveAs(path.join(out, "application-demonstration.webm"));

    await fs.writeFile(
      path.join(out, "boundary-browser-results.json"),

      JSON.stringify(results, null, 2),
    );

    console.log(JSON.stringify(results, null, 2));
  } catch (e) {
    console.error(e);

    if (page)
      await page

        .screenshot({
          path: path.join(out, "boundary-failure.png"),

          timeout: 10000,
        })

        .catch(() => {});

    throw e;
  } finally {
    clearTimeout(deadline);

    await browser?.close();

    if (server) await new Promise((r) => server.close(r));

    if (ownedAPI && ownedAPI.exitCode === null) {
      if (process.platform === "win32") {
        try {
          execFileSync("taskkill", ["/PID", String(ownedAPI.pid), "/T", "/F"], {
            stdio: "ignore",
            windowsHide: true,
          });
        } catch {}
      } else ownedAPI.kill();
    }
  }
})().catch((e) => {
  console.error(e);

  process.exitCode = 1;
});
