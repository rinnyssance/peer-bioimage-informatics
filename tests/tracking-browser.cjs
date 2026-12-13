// All media here is synthetic. This suite never opens a physical camera.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os"),
  http = require("node:http"),
  assert = require("node:assert/strict");
(async () => {
  const output =
    process.env.PEER_TEST_OUTPUT_DIR ||
    (await fs.mkdtemp(path.join(os.tmpdir(), "peer-tracking-")));
  await fs.mkdir(output, { recursive: true });
  const dist = path.resolve(__dirname, "../dist"),
    results = {
      passed: [],
      pageErrors: [],
      externalRequests: [],
      physicalCameraTested: false,
    };
  const server = http.createServer(async (req, res) => {
    try {
      let name = new URL(req.url, "http://local").pathname;
      name = name.replace(/^\/peer-bioimage-informatics\//, "/");
      const file = path.resolve(
        dist,
        "." + (name === "/" ? "/index.html" : name),
      );
      if (!file.startsWith(dist + path.sep)) throw Error();
      res.setHeader(
        "Content-Type",
        {
          ".js": "text/javascript",
          ".css": "text/css",
          ".html": "text/html",
          ".svg": "image/svg+xml",
          ".json": "application/json",
          ".png": "image/png",
        }[path.extname(file)] || "application/octet-stream",
      );
      res.end(await fs.readFile(file));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PEER_CHROME_PATH
      ? { executablePath: process.env.PEER_CHROME_PATH }
      : {}),
  });
  let page;
  const mark = (s) => {
    console.log("Tracking:", s);
    results.passed.push(s);
  };
  const deadline = setTimeout(() => {
    console.error("Tracking test deadline");
    process.exit(1);
  }, 180000);
  deadline.unref();
  try {
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 1050 },
    });
    await context.addInitScript(() => {
      window.__cameraRequests = 0;
      window.__liveCanvas = null;
      window.__liveX = 40;
      const devices = new EventTarget();
      devices.enumerateDevices = async () => [
        {
          deviceId: "synthetic",
          kind: "videoinput",
          label: "SYNTHETIC TRACKING TEST ONLY",
        },
      ];
      devices.getSupportedConstraints = () => ({
        width: true,
        height: true,
        frameRate: true,
      });
      devices.getUserMedia = async () => {
        window.__cameraRequests++;
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 180;
        const x = c.getContext("2d");
        window.__liveCanvas = c;
        const stream = c.captureStream(20);
        const draw = () => {
          if (!stream.active) return;
          x.fillStyle = "black";
          x.fillRect(0, 0, 320, 180);
          x.fillStyle = "white";
          x.fillRect(window.__liveX, 60, 30, 30);
          setTimeout(draw, 40);
        };
        draw();
        return stream;
      };
      Object.defineProperty(navigator, "mediaDevices", {
        value: devices,
        configurable: true,
      });
    });
    page = await context.newPage();
    page.setDefaultTimeout(25000);
    async function calibration(id, value) {
      await page.locator("#lab-calibration").click();
      await page.locator(id).fill(value);
      await page
        .getByRole("button", { name: "Close Calibration", exact: true })
        .click();
    }

    page.on("pageerror", (e) => results.pageErrors.push(e.message));
    page.on("request", (req) => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith(origin))
        results.externalRequests.push(req.url());
    });
    console.log("Opening synthetic tracking page");
    await page.goto(origin + "/peer-bioimage-informatics/#/live");
    console.log("Opened synthetic tracking page");
    assert.equal(await page.evaluate(() => window.__cameraRequests), 0);
    assert.equal(
      await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((r) => /opencv-/.test(r.name)),
      ),
      false,
    );
    await page.locator("#live-start").click();
    await page.waitForFunction(
      () => !document.querySelector("#live-capture").disabled,
    );
    await page.locator("#live-mode-tracking").click();
    await page
      .getByText("Detection and association settings", { exact: true })
      .click();
    await page.locator("#tracking-polarity").selectOption("bright");
    await page.locator("#tracking-minArea").fill("500");
    await page.locator("#tracking-maxArea").fill("1500");
    await page.locator("#tracking-interval").fill("0.25");
    console.log("Starting synthetic camera and tracking");
    await page.locator("#live-mode-tracking").click();
    await page.locator("#tracking-start").click();
    await page.waitForFunction(
      () =>
        Number(
          document.querySelector("#tracking-summary").textContent.split(" ")[0],
        ) >= 3,
    );
    await page.evaluate(() => (window.__liveX = 65));
    await page.waitForTimeout(350);
    await page.locator("#tracking-pause").click();
    assert.equal(
      await page.locator("#tracking-status").textContent(),
      "PAUSED",
    );
    const count = await page.locator("#tracking-summary").textContent();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#tracking-summary").textContent(), count);
    await page.locator("#live-mode-tracking").click();
    await page.locator("#tracking-start").click();
    await page.waitForTimeout(350);
    await page.locator("#tracking-overlays").uncheck();
    assert.equal(
      await page
        .locator("#live-video")
        .evaluate((v) => Boolean(v.srcObject?.active)),
      true,
    );
    await page.locator("#tracking-overlays").check();
    await page.waitForTimeout(200);
    await page.locator("#tracking-pause").click();
    await page.locator("#tracking-heading").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(output, "tracking-ivory.png"),
      fullPage: true,
    });
    await page.locator("#theme").click();
    await page.screenshot({
      path: path.join(output, "tracking-darkroom.png"),
      fullPage: true,
    });
    await page.locator("#tracking-stop").click();
    async function bundle(name) {
      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      const event = page.waitForEvent("download");
      await page.locator("#tracking-json").click();
      const d = await event;
      const target = path.join(output, name);
      await d.saveAs(target);
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));
      return JSON.parse(await fs.readFile(target, "utf8"));
    }
    const live = await bundle("live-tracking.json");
    assert.ok(live.frames.length >= 4);
    assert.ok(live.rows.some((r) => r.status === "lost"));
    assert.ok(
      new Set(live.rows.filter((r) => r.x_px !== null).map((r) => r.object_id))
        .size >= 2,
    );
    assert.equal(live.calibration, null);
    assert.ok(
      live.frames.every(
        (f) =>
          f.original_width === 320 &&
          f.original_png.startsWith("data:image/png;base64,"),
      ),
    );
    await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
    const csvEvent = page.waitForEvent("download");
    await page.locator("#tracking-csv").click();
    await (await csvEvent).saveAs(path.join(output, "live-tracking.csv"));
    await page.locator(".lab-export-menu").evaluate((el) => (el.open = false));
    await page.locator("#lab-drawer-analysis").click();
    const motion = page.locator(".trajectory-analysis:visible");
    await motion.getByText("Trajectory analysis", { exact: true }).click();
    await motion.getByLabel("Trajectory source").selectOption("linear");
    await motion.getByRole("img", { name: "Mean-square displacement", exact: true }).waitFor();
    await motion.getByLabel("Log-log MSD").check();
    await motion.getByText("Exploratory log-log slope: 2.00", { exact: false }).waitFor();
    const msdDownload = page.waitForEvent("download");
    await motion.getByRole("button", { name: "Export MSD CSV" }).click();
    const msdCsv = await fs.readFile(await (await msdDownload).path(), "utf8");
    assert.match(msdCsv, /"simulation-linear"/);
    assert.match(msdCsv, /"79","1","4"/);
    results.passed.push("Phase 4 browser worker plots the deterministic simulation and exports known MSD values");
    await motion.getByText("Feature evidence and labels", { exact: true }).click();
    const featureForm = motion.getByRole("form", { name: "Record feature evidence" });
    assert.equal(await featureForm.getByLabel("Annotation task").inputValue(), "motion");
    await featureForm.getByLabel("Researcher label").fill("Known linear simulation");
    await featureForm.getByLabel("Reviewer").fill("Fixture reviewer");
    await featureForm.getByLabel("Independent specimen or acquisition group").fill("Synthetic trajectory fixture");
    await featureForm.getByLabel("Evidence source or uncertainty").fill("Analytical 2 px/s motion in the generator.");
    await featureForm.getByRole("button", { name: "Record feature evidence" }).click();
    const evidenceDownload = page.waitForEvent("download");
    await motion.getByRole("button", { name: "Export feature evidence JSON" }).click();
    const evidence = JSON.parse(await fs.readFile(await (await evidenceDownload).path(), "utf8"));
    assert.equal(evidence.records[0].source.kind, "simulation");
    assert.equal(evidence.records[0].features.average_speed, 2);
    results.passed.push("Phase 5 motion evidence preserves the simulation source and measured speed");

    await motion.getByText("Trajectory analysis", { exact: true }).click();

    mark(
      "live OpenCV, overlays/original feed, pause, resumed IDs, loss/provenance and CSV",
    );
    page.on("dialog", (d) => d.accept());
    await page.locator("#tracking-reset").click();
    await page.locator("#live-stop").click();
    // A native, encoded WebM with independently specified square positions.
    const bytes = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      const stream = canvas.captureStream(20),
        rec = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" }),
        chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      const done = new Promise((r) => (rec.onstop = r));
      rec.start();
      for (let frame = 0; frame < 40; frame++) {
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = "white";
        ctx.fillRect(30 + 30 * Math.floor(frame / 10), 60, 30, 30);
        await new Promise((r) => setTimeout(r, 50));
      }
      rec.stop();
      await done;
      stream.getTracks().forEach((t) => t.stop());
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    });
    const videoFile = path.join(output, "synthetic-known-trajectory.webm");
    await fs.writeFile(videoFile, Buffer.from(bytes));
    await page.locator("#tracking-source").selectOption("file");
    await page.locator("#tracking-file").setInputFiles(videoFile);
    await page.waitForFunction(
      () => !document.querySelector("#tracking-start").disabled,
    );
    await page.locator("#tracking-interval").fill("0.5");
    await calibration("#tracking-scale", "0.5");
    await calibration(
      "#tracking-reference",
      "Synthetic test calibration only; not microscope calibration",
    );
    const bundles = [];
    for (let pass = 0; pass < 2; pass++) {
      await page.locator("#live-mode-tracking").click();
      await page.locator("#tracking-start").click();
      await page.waitForFunction(
        () =>
          document.querySelector("#tracking-status").textContent === "STOPPED",
      );
      assert.equal(await page.locator("#tracking-error").count(), 0);
      bundles.push(await bundle(`replay-${pass}.json`));
      if (!pass) await page.locator("#tracking-reset").click();
    }
    const observations = (b) =>
      b.rows.map((r) => [
        r.sample,
        r.object_id,
        r.x_px,
        r.y_px,
        r.status,
        r.uncertain,
      ]);
    assert.deepEqual(observations(bundles[0]), observations(bundles[1]));
    const found = bundles[0].rows.filter((r) => r.x_px !== null);
    assert.ok(found.length >= 4);
    assert.ok(new Set(found.map((r) => Math.round(r.x_px))).size >= 3);
    for (const r of found) {
      assert.ok(Math.abs(r.y_px - 74.5) < 1);
      assert.ok(
        [44.5, 74.5, 104.5, 134.5].some((x) => Math.abs(x - r.x_px) < 1),
      );
      assert.equal(r.x_um, r.x_px * 0.5);
    }
    // Independent check against the known square in each retained decoded original.
    for (const f of bundles[0].frames) {
      assert.equal(
        f.sha256,
        require("node:crypto")
          .createHash("sha256")
          .update(Buffer.from(f.original_png.split(",")[1], "base64"))
          .digest("hex"),
      );
      const truth = await page.evaluate(async (png) => {
        const img = new Image();
        img.src = png;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 180;
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, 320, 180).data;
        let min = 320,
          max = -1;
        for (let y = 50; y < 100; y++)
          for (let px = 0; px < 320; px++)
            if (d[(y * 320 + px) * 4] > 200) {
              min = Math.min(min, px);
              max = Math.max(max, px);
            }
        return (min + max) / 2;
      }, f.original_png);
      assert.ok(Math.abs(f.detections.find((d) => d.x !== null).x - truth) < 1);
    }
    mark(
      "native recorded synthetic video, known trajectory, independent original-frame check and deterministic replay",
    );
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 950 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }
    await page.screenshot({
      path: path.join(output, "tracking-mobile.png"),
      fullPage: true,
    });
    mark("responsive tracking controls");
    await page.locator("#tracking-reset").click();
    assert.equal(
      bundles[0].source_sha256,
      require("node:crypto")
        .createHash("sha256")
        .update(Buffer.from(bytes))
        .digest("hex"),
    );
    await calibration("#tracking-scale", "0");
    await page.locator("#live-mode-tracking").click();
    await page.locator("#tracking-start").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#tracking-error")
        ?.textContent.includes("Calibration"),
    );
    assert.ok(
      (await page.locator("#tracking-summary").textContent()).startsWith(
        "0 samples",
      ),
    );
    await page.locator("#tracking-reset").click();
    await calibration("#tracking-scale", "0.5");
    await page.locator("#tracking-replay").evaluate((video) =>
      Object.defineProperty(video, "duration", {
        configurable: true,
        get: () => Infinity,
      }),
    );
    await page.locator("#live-mode-tracking").click();
    await page.locator("#tracking-start").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#tracking-error")
        ?.textContent.includes("duration is unavailable"),
    );
    assert.ok(
      (await page.locator("#tracking-summary").textContent()).startsWith(
        "0 samples",
      ),
    );
    await page
      .locator("#tracking-replay")
      .evaluate((video) => delete video.duration);
    await page.locator("#tracking-reset").click();
    mark(
      "invalid calibration and unknown-duration rejection without fabricated samples; source/frame hash checks",
    );
    await page.locator("#live-mode-tracking").click();
    await page.locator("#tracking-start").click();
    await page.waitForFunction(
      () =>
        document.querySelector("#tracking-status").textContent === "RUNNING",
    );
    await page.locator('[data-view="workspace"]').click();
    await page.waitForTimeout(250);
    assert.equal(
      await page.locator("#tracking-status").textContent(),
      "STOPPED",
    );
    mark("departure cancels processing");
    assert.deepEqual(results.pageErrors, []);
    assert.deepEqual(results.externalRequests, []);
    await fs.writeFile(
      path.join(output, "tracking-browser-results.json"),
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results, null, 2));
  } catch (e) {
    console.error("Tracking failure:", e);
    if (page)
      await page
        .screenshot({
          path: path.join(output, "tracking-failure.png"),
          fullPage: true,
          timeout: 10000,
        })
        .catch(() => {});
    throw e;
  } finally {
    clearTimeout(deadline);
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
