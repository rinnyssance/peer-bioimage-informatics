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
