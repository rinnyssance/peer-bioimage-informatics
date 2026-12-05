// Real recorded microscopy -> camera-stream adapter -> actual local Python API.
// No geometric substitute, mocked segmentation response, or biological accuracy claim.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const { spawn, execFileSync } = require("node:child_process");
(async () => {
  const root = path.resolve(__dirname, ".."),
    dist = path.join(root, "dist"),
    input = process.env.PEER_MICROSCOPY_VIDEO;
  if (!input)
    throw Error(
      "Set PEER_MICROSCOPY_VIDEO to a real microscopy recording; no synthetic fallback is used.",
    );
  const output =
    process.env.PEER_TEST_OUTPUT_DIR ||
    path.join(require("node:os").tmpdir(), "peer-live-instances-" + Date.now());
  await fs.mkdir(output, { recursive: true });
  const browserEngine = process.env.PEER_BROWSER_ENGINE === "1";
  let api, browser, context, server;
  const errors = [];
  let page;
  try {
    if (!browserEngine)
      try {
        const h = await fetch("http://127.0.0.1:4174/health");
        assert.match((await h.json()).engine, /watershed-live/);
      } catch {
        api = spawn(
          process.env.PEER_PYTHON_PATH || "python",
          ["-u", "local_engine/server.py"],
          { cwd: root, windowsHide: true, stdio: "ignore" },
        );
        for (let i = 0; i < 300; i++) {
          await new Promise((r) => setTimeout(r, 200));
          try {
            if ((await fetch("http://127.0.0.1:4174/health")).ok) break;
          } catch {}
        }
      }
    server = http.createServer(async (req, res) => {
      try {
        const name = decodeURIComponent(
          new URL(req.url, "http://local").pathname,
        );
        if (name === "/peer-microscopy-input.webm") {
          res.writeHead(200, { "Content-Type": "video/webm" });
          res.end(await fs.readFile(input));
          return;
        }
        const file = path.resolve(
          dist,
          "." + (name === "/" ? "/index.html" : name),
        );
        if (!file.startsWith(dist + path.sep)) throw Error();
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
        res.end(await fs.readFile(file));
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    const port = Number(
      process.env.PEER_LIVE_TEST_PORT || (browserEngine ? 4185 : 4183),
    );
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", resolve);
    });
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PEER_CHROME_PATH
        ? { executablePath: process.env.PEER_CHROME_PATH }
        : {}),
    });
    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
      recordVideo:
        process.env.PEER_RECORD_SCREEN === "false"
          ? undefined
          : {
              dir: path.join(output, "screen-recording"),
              size: { width: 1440, height: 900 },
            },
    });
    await context.addInitScript(() => {
      const media = new EventTarget();
      media.getSupportedConstraints = () => ({});
      media.enumerateDevices = async () => [
        {
          kind: "videoinput",
          deviceId: "microscopy-replay",
          label: "Recorded microscopy adapter; not physical camera",
        },
      ];
      media.getUserMedia = async () => {
        const v = document.createElement("video");
        v.muted = true;
        v.loop = true;
        v.src = "/peer-microscopy-input.webm";
        v.style.cssText =
          "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
        document.body.append(v);
        await v.play();
        const stream = v.captureStream();
        window.__microscopySource = v;
        window.__sourceTrack = stream.getVideoTracks()[0];
        const original = window.__sourceTrack.stop.bind(window.__sourceTrack);
        window.__sourceTrack.stop = () => {
          original();
          v.pause();
          v.remove();
        };
        return stream;
      };
      Object.defineProperty(navigator, "mediaDevices", {
        value: media,
        configurable: true,
      });
      window.__beats = 0;
      setInterval(() => window.__beats++, 50);
    });
    page = await context.newPage();
    const loopbackRequests = [];
    page.on("request", (request) => {
      if (new URL(request.url()).port === "4174")
        loopbackRequests.push(request.url());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto(`http://127.0.0.1:${port}/#/live`, {
      waitUntil: "networkidle",
    });
    console.log("Replay: starting microscopy stream");
    await page.locator("#live-start").click();
    await page.waitForFunction(
      () => !document.querySelector("#live-capture").disabled,
    );
    await page.evaluate(() => {
      window.__decodedFrames = 0;
      const v = document.querySelector("#live-video");
      const tick = () => {
        window.__decodedFrames++;
        v.requestVideoFrameCallback(tick);
      };
      v.requestVideoFrameCallback(tick);
    });
    if (process.env.PEER_INSTANCE_PRESET) {
      await page.locator("#live-mode-segmentation").click();
      await page
        .locator("#live-seg-preset")
        .selectOption(process.env.PEER_INSTANCE_PRESET);
    }
    const before = await page.evaluate(() => ({
      now: performance.now(),
      beats: window.__beats,
      frames: window.__decodedFrames,
    }));
    console.log("Replay: starting real watershed sampling");
    await page.locator("#live-mode-segmentation").click();
    if (browserEngine) {
      await page.locator("#live-seg-advanced").click();
      await page.locator("#live-seg-width").fill("319");
      await page
        .getByRole("button", { name: "Close Advanced segmentation settings" })
        .click();
    }
    assert.equal(await page.locator("#live-seg-ids").isChecked(), false);
    await page.locator("#live-seg-start").click();
    await page.waitForFunction(
      () =>
        Number(document.querySelector("#live-seg-summary").dataset.accepted) >=
        3,
      null,
      { timeout: 90000 },
    );
    const ink = () => {
      const c = document.querySelector("#live-seg-overlay");
      return [
        ...c.getContext("2d").getImageData(0, 0, c.width, c.height).data,
      ].filter((v, i) => i % 4 === 3 && v > 0).length;
    };
    await page.waitForFunction(ink);
    await page.locator(".live-video-stage").screenshot({
      path: path.join(output, "actual-live-boundaries-ivory.png"),
    });
    await page.locator("#theme").click();
    await page.waitForFunction(ink);
    await page.locator(".live-video-stage").screenshot({
      path: path.join(output, "actual-live-boundaries-darkroom.png"),
    });
    await page.locator("#live-seg-fill").check();
    await page.locator("#live-seg-ids").uncheck();
    await page.waitForFunction(ink);
    const after = await page.evaluate(() => ({
      now: performance.now(),
      beats: window.__beats,
      frames: window.__decodedFrames,
    }));
    assert.ok(after.beats - before.beats > 10);
    assert.ok(after.frames - before.frames > 10);
    await page.locator("#live-seg-pause").click();
    assert.ok((await page.evaluate(ink)) > 0);
    assert.equal(
      await page.locator("#live-seg-view-status").getAttribute("data-view"),
      "analyzed",
    );
    const paused = Number(
      await page.locator("#live-seg-summary").getAttribute("data-samples"),
    );
    await page.waitForTimeout(1500);
    assert.equal(
      Number(
        await page.locator("#live-seg-summary").getAttribute("data-samples"),
      ),
      paused,
    );
    await page.locator("#live-seg-start").click();
    await page.waitForFunction(
      (n) =>
        Number(document.querySelector("#live-seg-summary").dataset.samples) > n,
      paused,
      { timeout: 60000 },
    );
    await page.locator("#live-seg-pause").click();
    assert.ok((await page.evaluate(ink)) > 0);
    assert.equal(
      await page.locator("#live-seg-view-status").getAttribute("data-view"),
      "analyzed",
    );
    async function save(selector, name) {
      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      const waiting = page.waitForEvent("download");
      await page.locator(selector).click();
      await (await waiting).saveAs(path.join(output, name));
      return fs.readFile(path.join(output, name), "utf8");
    }
    const bundle = JSON.parse(
      await save("#live-seg-json", "actual-live-instances.json"),
    );
    await page.locator(".lab-export-menu").evaluate((el) => (el.open = false));
    const sample = bundle.frames.filter((f) => !f.result.failed).at(-1);
    const last = sample.result;
    const { original_width: width, original_height: height } = sample;
    if (browserEngine) assert.ok(last.width < width && last.height < height);
    const display = await page
      .locator("#live-seg-overlay")
      .evaluate((element) => ({
        width: element.width,
        height: element.height,
      }));
    assert.deepEqual(display, { width, height });
    let offset = 0,
      chosen;
    for (const [id, length] of last.labels_rle) {
      if (id && length > 3) {
        chosen = { id, index: offset + Math.floor(length / 2) };
        break;
      }
      offset += length;
    }
    assert.ok(chosen);
    const box = await page.locator("#live-seg-overlay").boundingBox();
    const videoBox = await page.locator("#live-video").boundingBox();
    assert.deepEqual(box, videoBox);
    const fit = Math.min(box.width / width, box.height / height);
    await page.mouse.click(
      box.x +
        (box.width - width * fit) / 2 +
        ((chosen.index % last.width) + 0.5) * (width / last.width) * fit,
      box.y +
        (box.height - height * fit) / 2 +
        (Math.floor(chosen.index / last.width) + 0.5) *
          (height / last.height) *
          fit,
    );
    assert.match(
      await page.locator(".lab-region h3:visible").innerText(),
      new RegExp(`Candidate ${chosen.id}$`),
    );
    assert.equal(
      await page
        .locator(".lab-candidate-table tr[aria-selected=true]:visible")
        .count(),
      1,
    );
    await page.locator("#lab-controls-tab").click();
    if (
      (await page
        .locator("#live-seg-view-status")
        .getAttribute("data-view")) === "analyzed"
    ) {
      assert.equal(
        await page
          .locator("#live-video")
          .evaluate((el) => getComputedStyle(el).visibility),
        "hidden",
      );
    }

    const csv = await save("#live-seg-csv", "actual-live-instances.csv");
    assert.ok(bundle.frames.length >= 4);
    assert.ok(
      bundle.frames.every(
        (f) =>
          f.source_png.startsWith("data:image/png;base64,") &&
          (f.result.failed || f.result.labels_rle.length),
      ),
    );
    assert.ok(new Set(bundle.frames.map((f) => f.original_sha256)).size >= 3);
    assert.ok(bundle.rows.some((r) => r.area_px2 > 0));
    assert.ok(last.cells.some((candidate) => candidate.perimeter_px > 0));
    if (Math.abs(width / last.width - height / last.height) < 1e-6) {
      assert.ok(bundle.rows.some((r) => r.perimeter_px > 0));
    } else {
      assert.ok(bundle.rows.every((r) => r.perimeter_px == null));
    }
    assert.ok(bundle.rows.every((r) => r.estimated_velocity_um_s == null));
    assert.match(csv, /circularity/);
    assert.match(csv, /estimated_velocity_um_s/);
    for (const [width, height] of [
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));
      await page.locator("#lab-controls-tab").click();
      assert.ok(await page.locator("#live-seg-start").isVisible());
      assert.ok(await page.locator("#live-capture").isVisible());
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollHeight > innerHeight,
        ),
        false,
      );
      for (const theme of ["ivory", "darkroom"]) {
        const dark = await page.evaluate(() =>
          document.body.classList.contains("dark"),
        );
        if (dark !== (theme === "darkroom"))
          await page.locator("#theme").click();
        await page.waitForTimeout(350);
        await page.screenshot({
          path: path.join(output, `after-${width}x${height}-${theme}.png`),
        });
      }
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }
    await page.locator("#live-mode-observation").click();
    assert.equal(await page.evaluate(ink), 0);
    if (browserEngine) {
      await page.locator("#live-mode-segmentation").click();
      await page.getByRole("button", { name: "Save run to Library" }).click();
      await page.getByText("Saved to Library", { exact: true }).waitFor();
      await page.locator("#live-mode-observation").click();
      await page.locator("#lab-drawer-captures").click();
      await page.locator("#live-capture").click();
      await page
        .getByText("Still: Saved to Library", { exact: true })
        .waitFor();
      await page.locator("#live-record").click();
      await page.waitForTimeout(1200);
      await page.locator("#live-record-stop").click();
      await page
        .getByText("Recording: Saved to Library", { exact: true })
        .waitFor();
      await page.locator('[data-view="specimens"]').click();
      await page.waitForFunction(
        () => window.__sourceTrack.readyState === "ended",
      );
      await page.reload();
      await page
        .getByRole("button", { name: "Play recording", exact: true })
        .click();
      await page
        .getByRole("dialog", { name: "Saved recording" })
        .locator("video")
        .waitFor();
      await page.getByRole("button", { name: "Close Saved recording" }).click();
      await page
        .getByRole("button", { name: "Open analysis", exact: true })
        .click();
      await page
        .getByRole("dialog", { name: "Saved analysis" })
        .getByRole("img", { name: "Original analyzed image" })
        .waitFor();
      await page.getByRole("button", { name: "Close Saved analysis" }).click();
      const capture = page.locator(".library-cards article").filter({
        has: page.getByRole("button", { name: "Preview image", exact: true }),
      });
      const preview = page.getByRole("dialog", { name: "Image preview" });
      const thumbnail = capture.locator(".library-image-tile img");
      await thumbnail.evaluate((img) => img.decode());
      assert.equal(await thumbnail.evaluate((img) => img.naturalHeight), 240);
      async function previewHash() {
        await capture
          .getByRole("button", { name: "Preview image", exact: true })
          .click();
        await preview.getByText(/640 × 480 px/).waitFor();
        const digest = await preview
          .locator("img")
          .evaluate(async (element) =>
            Array.from(
              new Uint8Array(
                await crypto.subtle.digest(
                  "SHA-256",
                  await (await fetch(element.src)).arrayBuffer(),
                ),
              ),
            ),
          );
        await preview
          .getByRole("button", { name: "Close Image preview" })
          .click();
        return digest;
      }
      const originalHash = await previewHash();
      await capture.locator(".library-more summary").click();
      await capture
        .getByRole("button", { name: "Rename", exact: true })
        .click();
      const rename = page.getByRole("dialog", { name: "Rename Library entry" });
      await rename
        .getByLabel("Name", { exact: true })
        .fill("Renamed microscope capture");
      await rename
        .getByRole("button", { name: "Save name", exact: true })
        .click();
      await rename.waitFor({ state: "hidden" });
      await page.reload();
      await capture
        .getByRole("heading", { name: "Renamed microscope capture" })
        .waitFor();
      assert.deepEqual(await previewHash(), originalHash);
      await page
        .getByRole("button", { name: "Open specimen", exact: true })
        .click();
      await page.waitForURL("**/#/workspace");
    } else {
      await page.locator('[data-view="observations"]').click();
      await page.waitForFunction(
        () => window.__sourceTrack.readyState === "ended",
      );
    }
    assert.deepEqual(errors, []);
    if (browserEngine) assert.deepEqual(loopbackRequests, []);
    assert.ok(
      bundle.frames.some(
        (frame) =>
          frame.result.engine ===
          (browserEngine
            ? "peer-opencv-instances-1"
            : "peer-watershed-live-2026-11-29.2"),
      ),
    );
    const latencies = bundle.frames
      .filter((f) => !f.result.failed)
      .map((f) => f.latency_ms)
      .sort((a, b) => a - b);
    const report = {
      input_sha256: crypto
        .createHash("sha256")
        .update(await fs.readFile(input))
        .digest("hex"),
      input_kind:
        "Actual recorded microscopy, replayed at native playback speed through a MediaStream adapter",
      physical_camera_tested: false,
      mocked_segmentation: false,
      engine: bundle.engine,
      matched_rows: bundle.rows.filter(
        (row) => row.identity_status === "matched" && !row.uncertain,
      ).length,
      desktop_sizes: [
        [1366, 768],
        [1440, 900],
        [1920, 1080],
      ],
      no_page_scrolling: true,
      mask_table_inspector_selection: true,
      stale_live_video_hidden_in_analyzed_view: true,
      default_ids_hidden: true,
      measured_playback_interval_s: (after.now - before.now) / 1000,
      frames: bundle.frames.length,
      accepted: bundle.accepted,
      discarded: bundle.discarded,
      candidate_counts: bundle.frames
        .filter((f) => !f.result.failed)
        .map((f) => f.result.count),
      latency_ms: {
        min: latencies[0],
        median: latencies[Math.floor(latencies.length / 2)],
        max: latencies.at(-1),
      },
      camera_frames_during_processing: after.frames - before.frames,
      ui_heartbeat_during_processing: after.beats - before.beats,
      pause_preserves_explicitly_labeled_analyzed_sample: true,
      resume_samples_new_frames: true,
      originals_masks_provenance_export: true,
      uncalibrated_velocity_blank: true,
      pageErrors: errors,
      scientifically_validated: false,
    };
    await fs.writeFile(
      path.join(output, "live-segmentation-results.json"),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
  } catch (e) {
    if (page) {
      console.error(
        (await page.locator("#live-seg-error").count())
          ? await page.locator("#live-seg-error").textContent()
          : "No error element",
      );
      await page
        .screenshot({ path: path.join(output, "failure.png"), fullPage: true })
        .catch(() => {});
    }
    throw e;
  } finally {
    await context?.close();
    await browser?.close();
    if (server) await new Promise((r) => server.close(r));
    if (api && api.exitCode === null) {
      if (process.platform === "win32")
        try {
          execFileSync("taskkill", ["/PID", String(api.pid), "/T", "/F"], {
            windowsHide: true,
            stdio: "ignore",
          });
        } catch {}
      else api.kill();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
