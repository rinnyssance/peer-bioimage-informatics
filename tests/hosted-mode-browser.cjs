// Public-origin emulation serves the real production bytes locally; no deployment.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || "playwright");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict");
(async () => {
  const dist = path.resolve(__dirname, "../dist"),
    output =
      process.env.PEER_TEST_OUTPUT_DIR ||
      (await fs.mkdtemp(path.join(os.tmpdir(), "peer-web-")));
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PEER_CHROME_PATH
      ? { executablePath: process.env.PEER_CHROME_PATH }
      : {}),
  });
  const result = {
    passed: [],
    pageErrors: [],
    localAPIRequests: [],
    deploymentPerformed: false,
  };
  try {
    for (const mount of ["/", "/peer-bioimage-informatics/"]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      await context.route("https://peer-preview.invalid/**", async (route) => {
        try {
          let name = new URL(route.request().url()).pathname;
          if (mount !== "/") name = "/" + name.slice(mount.length);
          const file = path.resolve(
            dist,
            "." + (name === "/" ? "/index.html" : name),
          );
          if (!file.startsWith(dist + path.sep)) throw Error();
          await route.fulfill({
            body: await fs.readFile(file),
            contentType:
              {
                ".html": "text/html",
                ".js": "text/javascript",
                ".css": "text/css",
                ".json": "application/json",
                ".png": "image/png",
                ".svg": "image/svg+xml",
                ".ttf": "font/ttf",
                ".md": "text/plain",
              }[path.extname(file)] || "application/octet-stream",
          });
        } catch {
          await route.fulfill({ status: 404, body: "Not found" });
        }
      });
      const page = await context.newPage();
      page.on("pageerror", (e) => result.pageErrors.push(e.message));
      page.on("request", (r) => {
        if (/https?:\/\/(127\.0\.0\.1|localhost):4174/.test(r.url()))
          result.localAPIRequests.push(r.url());
      });
      await page.goto(`https://peer-preview.invalid${mount}#/live`);
      assert.ok(
        (await page.locator("#peer-build").innerText()).includes(
          "Peer Web · v0.2.0",
        ),
      );
      assert.equal(await page.locator("#live-start").isEnabled(), true);
      assert.equal(await page.locator("#live-mode-tracking").isEnabled(), true);
      await page.locator("#live-mode-segmentation").click();
      await page.locator("#segment-source").selectOption("snapshot");
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      }
      await page.locator("#seg-browser-engine").waitFor();
      assert.equal(await page.locator("#seg-health").isVisible(), false);
      await page.locator("#seg-example").click();
      await page.locator("#seg-run").click();
      await page.waitForFunction(
        () => document.querySelector("#seg-status")?.textContent === "COMPLETE",
      );
      assert.ok(parseInt(await page.locator("#seg-count").innerText(), 10) > 0);
      await page.locator(".lab-export-menu summary").click();
      await page
        .getByRole("button", { name: "Save run to Library", exact: true })
        .click();
      await page.getByText("Saved to Library", { exact: true }).waitFor();
      await page.locator('[data-view="specimens"]').click();
      await page.reload();
      await page.getByRole("button", { name: "Open analysis" }).click();
      await page
        .getByRole("dialog", { name: "Saved analysis" })
        .getByRole("img", { name: "Original analyzed image" })
        .waitFor();
      result.passed.push(
        `${mount}: browser watershed processes credited microscopy, saves and reopens a Library run, and makes zero localhost API requests`,
      );
      await page.keyboard.press("Escape");
      await page.locator('[data-view="creative"]').click();
      const specimen = page.getByRole("img", {
        name: "Current microscopy specimen",
      });
      await specimen.waitFor();
      await page.evaluate(async () => {
        await Promise.all(
          ["Inter", "Newsreader", '"Spline Sans Mono"'].map((family) =>
            document.fonts.load("400 16px " + family).then((faces) => {
              if (!faces.length)
                throw new Error("Pilot font missing: " + family);
            }),
          ),
        );
      });
      const source = await specimen.getAttribute("src");
      await page.getByRole("button", { name: "Amber", exact: true }).click();
      assert.match(
        await specimen.evaluate((image) => image.style.filter),
        /sepia\(0.65\)/,
      );
      await page.getByRole("button", { name: "Original", exact: true }).click();
      assert.equal(
        await specimen.evaluate((image) => image.style.filter),
        "none",
      );
      assert.equal(await specimen.getAttribute("src"), source);
      await page.getByRole("button", { name: "Edited", exact: true }).click();
      if (mount !== "/") {
        await page.screenshot({
          path: path.join(output, "creative-lab-ivory.png"),
        });
        await page.locator("#theme").click();
        await page.screenshot({
          path: path.join(output, "creative-lab-darkroom.png"),
        });
      }
      await page
        .getByRole("link", { name: "Open Sketchbook", exact: true })
        .click();
      const drawing = page.getByRole("region", { name: "Sketchbook drawing" });
      const canvas = drawing.getByLabel("Sketch canvas");
      await canvas.waitFor();
      const bounds = await canvas.boundingBox();
      await page.mouse.move(bounds.x + 30, bounds.y + 30);
      await page.mouse.down();
      await page.mouse.move(bounds.x + 150, bounds.y + 90, { steps: 8 });
      await page.mouse.up();
      const undo = drawing.getByRole("button", { name: "Undo", exact: true });
      assert.equal(await undo.isEnabled(), true);
      await undo.click();
      assert.equal(await undo.isEnabled(), false);
      await drawing.getByRole("button", { name: "Redo", exact: true }).click();
      await drawing
        .getByRole("button", { name: "Save Sketch", exact: true })
        .click();
      await drawing.getByText("Sketch saved to Library.").waitFor();
      const pngDownload = page.waitForEvent("download");
      await drawing
        .getByRole("button", { name: "Export Sketch PNG", exact: true })
        .click();
      const png = await fs.readFile(await (await pngDownload).path());
      assert.equal(png.readUInt32BE(16), 800);
      assert.equal(png.readUInt32BE(20), 600);
      if (mount !== "/")
        await page.screenshot({
          path: path.join(output, "sketchbook-studio.png"),
        });
      await page.locator('[data-view="specimens"]').click();
      await page.reload();
      await page
        .getByRole("button", { name: "Open sketch", exact: true })
        .click();
      await drawing
        .getByRole("button", { name: "Save Sketch", exact: true })
        .waitFor();
      assert.equal(
        await drawing
          .getByRole("button", { name: "Save Sketch", exact: true })
          .isEnabled(),
        true,
      );
      await page.locator('[data-view="measurements"]').click();
      await page
        .locator("#measurements")
        .getByRole("button", { name: "Sketchbook", exact: true })
        .click();
      assert.equal(
        await drawing
          .getByRole("button", { name: "Save Sketch", exact: true })
          .isEnabled(),
        true,
      );
      await drawing.getByRole("button", { name: "Close Sketchbook" }).click();
      await page.locator('[data-view="sketchbook"]').click();
      await page
        .getByRole("link", { name: "Export Studio", exact: true })
        .first()
        .click();
      const shareDownload = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Download specimen and sketch PNG" })
        .click();
      assert.equal(
        (await shareDownload).suggestedFilename(),
        "peer-specimen-and-sketch.png",
      );
      await page.locator('[data-view="creative"]').click();
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      }
      await page.getByRole("link", { name: "Optional pilot feedback" }).click();
      await page
        .getByLabel("What could be improved?")
        .fill("Private local pilot response");
      const feedbackDownload = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download feedback" }).click();
      const feedback = JSON.parse(
        await fs.readFile(await (await feedbackDownload).path(), "utf8"),
      );
      assert.equal(feedback.responses.comments, "Private local pilot response");
      result.passed.push(
        `${mount}: local fonts, Creative Display isolation, drawing history, Library persistence and PNG and feedback downloads`,
      );
      await context.close();
    }
    assert.deepEqual(result.pageErrors, []);
    assert.deepEqual(result.localAPIRequests, []);
    await fs.writeFile(
      path.join(output, "hosted-mode-results.json"),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
