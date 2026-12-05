// Synthetic camera inputs for automated tests only. No physical device is opened.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  http = require("node:http"),
  os = require("node:os"),
  assert = require("node:assert/strict");

(async () => {
  let lastStep = "launch";
  let lastPage = null;
  const mark = (step) => {
    lastStep = step;
    console.log("Live Lab check:", step);
  };
  const watchdog = setTimeout(() => {
    console.error("Live Lab browser test deadline exceeded at:", lastStep);
    process.exit(1);
  }, 240000);
  watchdog.unref();
  const repo = path.resolve(__dirname, ".."),
    dist = path.join(repo, "dist");
  const output =
    process.env.PEER_TEST_OUTPUT_DIR ||
    (await fs.mkdtemp(path.join(os.tmpdir(), "peer-live-tests-")));
  await fs.mkdir(output, { recursive: true });
  const server = http.createServer(async (req, res) => {
    try {
      let name = decodeURIComponent(new URL(req.url, "http://local").pathname);
      if (name.startsWith("/peer-bioimage-informatics/"))
        name = "/" + name.slice("/peer-bioimage-informatics/".length);
      const file = path.resolve(
        dist,
        "." + (name === "/" ? "/index.html" : name),
      );
      if (!file.startsWith(dist + path.sep)) throw new Error();
      res.writeHead(200, {
        "Content-Type":
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".css": "text/css",
            ".json": "application/json",
            ".svg": "image/svg+xml",
            ".png": "image/png",
            ".md": "text/plain",
          }[path.extname(file)] || "application/octet-stream",
      });
      res.end(await fs.readFile(file));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`,
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PEER_CHROME_PATH
        ? { executablePath: process.env.PEER_CHROME_PATH }
        : {}),
    });
  const result = {
    passed: [],
    pageErrors: [],
    externalRequests: [],
    physicalCameraTested: false,
  };
  async function open(base = "/", mode = "normal") {
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 1000 },
    });
    await context.addInitScript(
      ({ initialMode }) => {
        window.__mode = initialMode;
        window.__requests = [];
        window.__streams = [];
        window.__trackStops = 0;
        window.__devices = [
          { deviceId: "test-camera-a", kind: "videoinput", label: "" },
          { deviceId: "test-camera-b", kind: "videoinput", label: "" },
        ];
        const media = new EventTarget();
        function stream() {
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 360;
          const ctx = canvas.getContext("2d");
          let frame = 0;
          function draw() {
            ctx.fillStyle = "#263d46";
            ctx.fillRect(0, 0, 640, 360);
            ctx.fillStyle = "#e4c2a8";
            ctx.font = "24px sans-serif";
            ctx.fillText("SYNTHETIC AUTOMATED TEST FEED", 28, 60);
            ctx.fillRect(30 + (frame++ % 300), 160, 40, 40);
          }
          draw();
          const timer = setInterval(draw, 70),
            value = canvas.captureStream(12),
            track = value.getVideoTracks()[0];
          Object.defineProperty(track, "label", {
            value: "Synthetic automated test camera",
          });
          const nativeStop = track.stop.bind(track);
          track.stop = () => {
            if (track.readyState === "live") window.__trackStops++;
            nativeStop();
            clearInterval(timer);
          };
          const nativeApply = track.applyConstraints.bind(track);
          track.applyConstraints = async (c) => {
            if (window.__mode === "applyfail")
              throw new DOMException(
                "synthetic request failure",
                "OverconstrainedError",
              );
            return nativeApply(c);
          };
          if (window.__mode === "noCapabilities")
            Object.defineProperty(track, "getCapabilities", {
              value: undefined,
            });
          window.__streams.push(value);
          return value;
        }
        media.getSupportedConstraints = () => ({
          deviceId: true,
          width: true,
          height: true,
          frameRate: true,
        });
        media.enumerateDevices = async () => window.__devices;
        media.getUserMedia = async (constraints) => {
          window.__requests.push(constraints);
          const errors = {
            denied: "NotAllowedError",
            missing: "NotFoundError",
            busy: "NotReadableError",
            overconstrained: "OverconstrainedError",
          };
          if (errors[window.__mode])
            throw new DOMException(
              "Synthetic test error",
              errors[window.__mode],
            );
          if (window.__mode === "pending")
            return new Promise((resolve) => {
              window.__releasePermission = () => resolve(stream());
            });
          if (window.__mode === "empty") return new MediaStream();
          window.__devices = window.__devices.map((device, index) => ({
            ...device,
            label: `Synthetic video input ${index + 1}`,
          }));
          return stream();
        };
        Object.defineProperty(navigator, "mediaDevices", {
          configurable: true,
          value: media,
        });
        if (initialMode === "noRecorder")
          Object.defineProperty(window, "MediaRecorder", {
            value: undefined,
            configurable: true,
          });
        const create = URL.createObjectURL.bind(URL),
          revoke = URL.revokeObjectURL.bind(URL);
        window.__objectURLs = new Set();
        URL.createObjectURL = (blob) => {
          const url = create(blob);
          window.__objectURLs.add(url);
          return url;
        };
        URL.revokeObjectURL = (url) => {
          window.__objectURLs.delete(url);
          revoke(url);
        };
      },
      { initialMode: mode },
    );
    const page = await context.newPage();
    lastPage = page;
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => result.pageErrors.push(error.message));
    page.on("request", (request) => {
      if (
        /^https?:/.test(request.url()) &&
        new URL(request.url()).origin !== origin
      )
        result.externalRequests.push(request.url());
    });
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(origin + base, { waitUntil: "networkidle" });
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#observation-rows [data-remove]").length ===
        10,
    );
    await page.locator('[data-view="live"]').click();
    await page.locator("#live").waitFor({ state: "visible" });
    return { page, context };
  }
  async function start(page) {
    await page.locator("#live-start").click();
    await page.waitForFunction(
      () => !document.getElementById("live-capture").disabled,
    );
  }
  async function save(page, selector, name) {
    if (selector.startsWith("#live-"))
      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
    const waiting = page.waitForEvent("download");
    await page.locator(selector).click();
    const file = path.join(output, name);
    await (await waiting).saveAs(file);
    return fs.readFile(file);
  }
  try {
    for (const base of ["/", "/peer-bioimage-informatics/"]) {
      const { page, context } = await open(base),
        prefix = base === "/" ? "root" : "project";
      mark(prefix + ": discovery and start");
      assert.equal(await page.evaluate(() => window.__requests.length), 0);
      await page.waitForFunction(
        () => document.querySelectorAll("#live-device option").length === 3,
      );
      await page.locator("#live-device").selectOption("test-camera-b");
      await start(page);
      assert.deepEqual(await page.evaluate(() => window.__requests[0]), {
        audio: false,
        video: { deviceId: { exact: "test-camera-b" } },
      });
      mark(prefix + ": Sketchbook dock retains the active camera");
      await page.locator("#live-video").evaluate((video) => {
        window.__videoBeforeDock = video;
        window.__streamBeforeDock = video.srcObject;
      });
      await page.locator("#live-sketchbook").click();
      const dock = page.getByRole("region", { name: "Sketchbook drawing" });
      await dock.getByLabel("Sketch canvas").waitFor();
      assert.equal(
        await page
          .locator("#live-video")
          .evaluate(
            (video) =>
              video === window.__videoBeforeDock &&
              video.srcObject === window.__streamBeforeDock &&
              video.srcObject.getVideoTracks()[0].readyState === "live",
          ),
        true,
      );
      await dock.getByRole("button", { name: "Close Sketchbook" }).click();
      assert.equal(await page.evaluate(() => window.__requests.length), 1);
      assert.equal(await page.evaluate(() => window.__trackStops), 0);
      await page.locator("#lab-drawer-diagnostics").click();
      assert.match(await page.locator("#live-settings").innerText(), /640/);
      assert.match(
        await page.locator("#live-capabilities").innerText(),
        /width/,
      );
      await page.locator("#live-capture").click();
      mark(prefix + ": PNG capture");
      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      await page.locator("#live-download-still").waitFor();
      const png = await save(
        page,
        "#live-download-still",
        prefix + "-capture.png",
      );
      assert.deepEqual(
        [...png.subarray(0, 8)],
        [137, 80, 78, 71, 13, 10, 26, 10],
      );
      assert.equal(png.readUInt32BE(16), 640);
      assert.equal(png.readUInt32BE(20), 360);
      const metadata = JSON.parse(
        await save(
          page,
          "#live-still-metadata",
          prefix + "-capture-metadata.json",
        ),
      );
      assert.equal(metadata.width, 640);
      assert.equal(metadata.physical_calibration, null);
      assert.equal(metadata.camera_label, "Synthetic automated test camera");
      assert.equal("deviceId" in metadata.track_settings, false);
      await page.locator("#camera-settings").click();
      await page.locator("#live-format").selectOption("video/webm");
      await page
        .getByRole("button", { name: "Close Camera settings", exact: true })
        .click();
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));
      mark(prefix + ": native recording");
      await page.locator("#live-record").click();
      await page.waitForFunction(() =>
        document
          .getElementById("live-record-state")
          .textContent.startsWith("Recording locally"),
      );
      // Allow native MediaRecorder to encode several actual synthetic video frames.
      await page.waitForTimeout(1300);
      await page.locator("#live-record-stop").click();
      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      await page.locator("#live-download-clip").waitFor();
      const clip = await save(
        page,
        "#live-download-clip",
        prefix + "-clip.webm",
      );
      assert.deepEqual([...clip.subarray(0, 4)], [26, 69, 223, 163]);
      await page.waitForFunction(
        () => document.getElementById("live-clip-preview").videoWidth === 640,
      );
      assert.equal(await page.locator("#live-record").isDisabled(), true);
      await page.locator("#live-stop").click();
      mark(prefix + ": recording complete and camera stopped");
      assert.equal(
        await page.evaluate(() =>
          window.__streams.every((stream) =>
            stream.getTracks().every((track) => track.readyState === "ended"),
          ),
        ),
        true,
      );
      assert.equal(
        await page.locator("#live-video").evaluate((video) => video.srcObject),
        null,
      );
      await page.locator('[data-view="specimens"]').click();
      const recordingCard = page.locator(".library-card").filter({
        has: page.getByRole("button", { name: "Play recording", exact: true }),
      });
      const playTile = recordingCard.getByRole("button", {
        name: "Play recording",
        exact: true,
      });
      await playTile.locator("img").evaluate((image) => image.decode());
      assert.equal(
        await playTile.locator("img").evaluate((image) => image.naturalWidth),
        360,
      );
      assert.equal(await recordingCard.locator("button:visible").count(), 1);
      await playTile.press("Enter");
      const savedRecording = page.getByRole("dialog", {
        name: "Saved recording",
      });
      await savedRecording.locator("video").evaluate((video) => {
        window.__libraryPlayer = video;
      });
      await page.waitForFunction(() => window.__libraryPlayer.currentTime > 0);
      assert.equal(new URL(page.url()).hash, "#/specimens");
      await page.keyboard.press("Escape");
      await savedRecording.waitFor({ state: "hidden" });
      assert.equal(
        await page.evaluate(() => window.__libraryPlayer.paused),
        true,
      );
      mark(prefix + ": Library recording thumbnail, autoplay and cleanup");
      await page.locator('[data-view="workspace"]').click();
      await page.locator("#pixel-size").fill("0.5");
      await page.locator("#apply-pixel-size").click();
      await page.locator('[data-view="live"]').click();
      await page.locator("#lab-drawer-captures").click();
      await page.locator("#live-transfer").click();
      await page.locator("#workspace").waitFor({ state: "visible" });
      assert.equal(
        await page.locator("#image-canvas").getAttribute("width"),
        "640",
      );
      assert.equal(
        await page.locator("#image-canvas").getAttribute("height"),
        "360",
      );
      assert.match(
        await page.locator("#active-scale-description").innerText(),
        /No physical scale/,
      );
      assert.equal(
        await page.locator("#observation-rows [data-remove]").count(),
        0,
      );
      const session = JSON.parse(
        await save(page, "#save-session", prefix + "-captured-session.json"),
      );
      mark(prefix + ": measurement transfer");
      assert.equal(session.version, 2);
      assert.equal(session.scale, null);
      assert.equal(session.image.example, false);
      assert.match(session.image.source, /Peer Live Lab still/);
      assert.match(session.image.source, /Synthetic automated test camera/);
      assert.equal(session.image.raster.width, 640);
      await page.locator('[data-view="live"]').click();
      await page.locator("#lab-drawer-captures").click();
      await page.locator("#live-discard-still").click();
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));
      await page.locator("#lab-drawer-captures").click();
      await page.locator("#live-discard-clip").click();
      await page.waitForTimeout(1200);
      assert.equal(await page.evaluate(() => window.__objectURLs.size), 0);
      await start(page);
      mark(prefix + ": second stream and route cleanup");
      await page.locator("#live-record").click();
      await page.waitForTimeout(400);
      await page.locator('[data-view="observations"]').click();
      await page.waitForFunction(() =>
        window.__streams.every((stream) =>
          stream.getTracks().every((track) => track.readyState === "ended"),
        ),
      );
      await page.locator('[data-view="live"]').click();
      await page.locator(".lab-export-menu").evaluate((el) => (el.open = true));
      await page.locator("#live-download-clip").waitFor();
      assert.match(await page.locator("#live-status").innerText(), /stopped/i);
      await page
        .locator(".lab-export-menu")
        .evaluate((el) => (el.open = false));
      await page.locator("#lab-drawer-captures").click();
      await page.locator("#live-discard-clip").click();
      mark(prefix + ": responsive layouts");
      for (const width of [
        320, 390, 768, 945, 1000, 1100, 1250, 1366, 1440, 1920,
      ]) {
        await page.setViewportSize({ width, height: 900 });
        for (let theme = 0; theme < 2; theme++) {
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
            `${prefix} ${width}`,
          );
          // A wrapped navigation row must remain inside the header, above acquisition.
          const layout = await page.evaluate(() => {
            const header = document
              .querySelector(".live-shell .masthead")
              .getBoundingClientRect();
            const toolbar = document
              .querySelector(".lab-toolbar")
              .getBoundingClientRect();
            const nav = document
              .querySelector(".masthead nav")
              .getBoundingClientRect();
            return {
              headerBottom: header.bottom,
              toolbarTop: toolbar.top,
              navBottom: nav.bottom,
              pageScroll: document.documentElement.scrollHeight > innerHeight,
            };
          });
          assert.ok(
            layout.navBottom <= layout.headerBottom + 1,
            `navigation escapes header at ${width}`,
          );
          assert.ok(
            layout.headerBottom <= layout.toolbarTop + 1,
            `header overlaps camera toolbar at ${width}`,
          );
          assert.equal(
            layout.pageScroll,
            false,
            `vertical page overflow at ${width}`,
          );
          await page.locator("#theme").click();
        }
      }
      result.passed.push(
        prefix +
          ": no automatic permission request; discovery/selection; full-resolution PNG; native playable WebM; capture metadata and uncalibrated session transfer; stop/navigation cleanup; URL release; responsive themes",
      );
      await context.close();
      mark(prefix + ": context closed");
    }
    for (const [mode, text] of [
      ["denied", "denied"],
      ["missing", "No matching"],
      ["busy", "could not be read"],
      ["overconstrained", "could not satisfy"],
      ["empty", "no live video track"],
    ]) {
      const { page, context } = await open("/", mode);
      mark("error state: " + mode);
      await page.locator("#live-start").click();
      await page.locator("#live-error").waitFor();
      assert.ok((await page.locator("#live-error").innerText()).includes(text));
      assert.equal(await page.locator("#live-capture").isDisabled(), true);
      await context.close();
    }
    result.passed.push(
      "Denied permission, absent/busy devices, failed constraints and empty streams render errors without fabricated preview",
    );
    for (const leave of ["cancel", "navigate"]) {
      mark("late permission: " + leave);
      const { page, context } = await open("/", "pending");
      await page.locator("#live-start").click();
      await page.waitForFunction(
        () => typeof window.__releasePermission === "function",
      );
      if (leave === "cancel") await page.locator("#live-stop").click();
      else await page.locator('[data-view="workspace"]').click();
      await page.evaluate(() => window.__releasePermission());
      await page.waitForFunction(() => window.__trackStops === 1);
      assert.equal(
        await page.evaluate(
          () => window.__streams[0].getVideoTracks()[0].readyState,
        ),
        "ended",
      );
      await context.close();
    }
    result.passed.push(
      "Late permission resolution after cancellation or route departure immediately releases the returned stream",
    );
    {
      const { page, context } = await open();
      await start(page);
      await page.evaluate(() => {
        window.__mode = "applyfail";
      });
      await page.locator("#camera-settings").click();
      await page.locator(".live-requests summary").click();
      await page.locator("#live-width").fill("640");
      await page.locator("#live-apply").click();
      await page
        .getByRole("button", { name: "Close Camera settings", exact: true })
        .click();
      await page.locator("#live-error").waitFor();
      assert.equal(await page.locator("#live-capture").isDisabled(), false);
      await page.evaluate(() => {
        const track = window.__streams[0].getVideoTracks()[0];
        track.stop();
        track.dispatchEvent(new Event("ended"));
      });
      await page.waitForFunction(() =>
        document
          .getElementById("live-status")
          .textContent.toLowerCase()
          .includes("camera error"),
      );
      assert.equal(
        await page.locator("#live-video").evaluate((video) => video.srcObject),
        null,
      );
      await context.close();
      result.passed.push(
        "Rejected setting updates retain preview; track-ended disconnect cleans the stream and exposes a restartable error",
      );
    }
    {
      const { page, context } = await open("/", "noCapabilities");
      await start(page);
      await page.locator("#lab-drawer-diagnostics").click();
      assert.match(
        await page.locator("#live-capabilities").innerText(),
        /not exposed/,
      );
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForFunction(() => window.__trackStops === 1);
      await context.close();
      const missing = await open("/", "noRecorder");
      await start(missing.page);
      assert.equal(
        await missing.page.locator("#live-record").isDisabled(),
        true,
      );
      assert.equal(
        await missing.page.locator("#live-capture").isDisabled(),
        false,
      );
      await missing.context.close();
      result.passed.push(
        "Missing capabilities and recording APIs degrade honestly; hidden-page cleanup stops the camera",
      );
    }
    assert.deepEqual(result.pageErrors, []);
    assert.deepEqual(result.externalRequests, []);
    await fs.writeFile(
      path.join(output, "live-lab-browser-results.json"),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result, null, 2));
  } catch (failure) {
    console.error("Failure at:", lastStep, failure);
    if (lastPage && !lastPage.isClosed()) {
      console.error(
        await lastPage.evaluate(() =>
          [...document.querySelectorAll("#live *")]
            .filter(
              (element) =>
                element.getBoundingClientRect().right > innerWidth + 1,
            )
            .map((element) => ({
              tag: element.tagName,
              id: element.id,
              className: element.className,
              width: Math.round(element.getBoundingClientRect().width),
              right: Math.round(element.getBoundingClientRect().right),
            }))
            .slice(0, 30),
        ),
      );
      await lastPage.screenshot({
        path: path.join(output, "live-failure.png"),
        fullPage: true,
      });
    }
    throw failure;
  } finally {
    mark("teardown");
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    clearTimeout(watchdog);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
