// Optional browser regression suite. No production dependency or remote service.
// Install Playwright separately, or set PEER_PLAYWRIGHT_PATH to its installation.
const { chromium } = require(process.env.PEER_PLAYWRIGHT_PATH || 'playwright');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname, '..');
  const dist = path.join(root, 'dist');
  await fs.access(path.join(dist, 'index.html'));
  const output = process.env.PEER_TEST_OUTPUT_DIR || await fs.mkdtemp(path.join(os.tmpdir(), 'peer-phase1a-'));
  await fs.mkdir(output, { recursive: true });
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
      const file = path.resolve(dist, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!file.startsWith(dist + path.sep)) throw new Error('Outside static directory');
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain', '.svg': 'image/svg+xml' }[path.extname(file)];
      res.writeHead(200, { 'Content-Type': type || 'application/octet-stream' });
      res.end(await fs.readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const chrome = process.env.PEER_CHROME_PATH;
  const browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });
  const result = { passed: [], pageErrors: [] };

  async function newPage() {
    const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1100 } });
    const page = await context.newPage();
    page.on('dialog', dialog => dialog.accept());
    page.on('pageerror', error => result.pageErrors.push(error.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelectorAll('#observation-rows tr').length === 10);
    return { page, context };
  }
  async function select(page, values) {
    if (!await page.locator('.coordinates-detail').evaluate(el => el.open)) await page.locator('.coordinates-detail summary').click();
    for (let index = 0; index < 4; index++) await page.locator('#' + ['x1', 'y1', 'x2', 'y2'][index]).fill(String(values[index]));
    await page.locator('#apply-points').click();
  }
  async function save(page, name) {
    const waiting = page.waitForEvent('download');
    await page.locator('#save-session').click();
    const file = path.join(output, name);
    await (await waiting).saveAs(file);
    return { file, value: JSON.parse(await fs.readFile(file, 'utf8')) };
  }
  let importIndex = 0;
  async function importValue(page, value) {
    // Each async import must produce a fresh notice; do not accept the previous rejection.
    await page.locator('#notice').evaluate(element => { element.textContent = ''; });
    // A disk path follows the real file-picker path and avoids copying a large
    // base64 payload through the automation transport.
    const file = path.join(output, 'import-' + (++importIndex) + '.json');
    await fs.writeFile(file, JSON.stringify(value));
    await page.locator('#session-file').setInputFiles(file);
  }
  async function rejectValue(page, value, errorPattern, count) {
    await importValue(page, value);
    await page.waitForFunction(() => document.getElementById('notice').textContent.startsWith('Unable to restore session:'));
    assert.match(await page.locator('#notice').innerText(), errorPattern);
    assert.equal(await page.locator('#observation-rows tr').count(), count);
  }
  try {
    {
      const { page, context } = await newPage();
      await select(page, [0, 0, 3, 4]);
      assert.equal(await page.locator('#distance-readout').innerText(), '5.00');
      await page.locator('#pixel-size').fill('.5');
      await page.locator('#calibration-source').fill('Synthetic test reference; not experimental data');
      await page.locator('#apply-pixel-size').click();
      await page.locator('#observer').fill('AI_PREPARED_DEMONSTRATION');
      await page.locator('#save-measurement').click();
      assert.equal(await page.locator('#observation-rows tr').count(), 11);
      assert.match(await page.locator('#observation-rows tr').last().innerText(), /User-reported observation/);
      await page.locator('#pixel-size').fill('.25'); await page.locator('#apply-pixel-size').click();
      const { value, file } = await save(page, 'small-v2.json');
      assert.equal(value.version, 2); assert.equal(value.rows[10].distance_um, 2.5);
      assert.equal(value.rows[10].um_per_px, .5); assert.equal(value.scale, .25);
      assert.equal(value.rows[10].origin, 'USER_OBSERVATION');
      assert.equal(value.image.raster.width, 512);
      const before = structuredClone(value);
      for (const field of ['sample_id', 'cell_id', 'observer', 'observed_at', 'source']) {
        const invalid = structuredClone(value); delete invalid.rows[10][field];
        await rejectValue(page, invalid, /must be/, 11);
      }
      const nullPoint = structuredClone(value); nullPoint.rows[10].x1_px = null;
      await rejectValue(page, nullPoint, /finite JSON number/, 11);
      const offImage = structuredClone(value);
      offImage.reference = { method: 'reference_line', image_id: value.image.id, calibration_id: 'outside', x1_px: 0, y1_px: 0, x2_px: 10000, y2_px: 0, known_length_um: 100 };
      offImage.scale = .01; offImage.calibrationId = 'outside';
      await rejectValue(page, offImage, /outside/, 11);
      const badFactor = structuredClone(value); badFactor.rows[10].distance_um = 999;
      await rejectValue(page, badFactor, /inconsistent/, 11);
      const badHash = structuredClone(value); badHash.image.encoded_sha256 = '0'.repeat(64);
      await rejectValue(page, badHash, /Encoded image content/, 11);
      const changed = await page.evaluate(() => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
        const ctx = canvas.getContext('2d'); ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 512, 512);
        return { src: canvas.toDataURL('image/png') };
      });
      const changedRaster = structuredClone(value); changedRaster.image.src = changed.src;
      changedRaster.image.encoded_sha256 = crypto.createHash('sha256').update(Buffer.from(changed.src.split(',')[1], 'base64')).digest('hex');
      await rejectValue(page, changedRaster, /Decoded image pixels/, 11);
      // This synthetic fixture is opaque white in every RGBA channel. Compute
      // its expected digest locally instead of serializing a million numbers
      // through the browser automation protocol.
      changedRaster.image.raster.sha256 = crypto.createHash('sha256').update(Buffer.alloc(512 * 512 * 4, 255)).digest('hex');
      await rejectValue(page, changedRaster, /pinned image content/, 11);
      assert.deepEqual(value, before);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelectorAll('#observation-rows tr').length === 10);
      await page.locator('#session-file').setInputFiles(file);
      await page.waitForFunction(() => document.querySelectorAll('#observation-rows tr').length === 11);
      assert.match(await page.locator('#active-scale-description').innerText(), /0\.250000/);
      assert.match(await page.locator('#observation-rows tr').last().innerText(), /5\.000\s+2\.500/);
      const unverified = structuredClone(value); unverified.rows[10].origin = 'IMPORTED_UNVERIFIED';
      await importValue(page, unverified);
      await page.waitForFunction(() => document.querySelector('#observation-rows tr:last-child').textContent.includes('Imported (unverified)'));
      await page.locator('[data-view="measurements"]').click();
      await page.locator('#dataset-manual').click();
      assert.match(await page.locator('#dataset-description').innerText(), /0 user-reported observations, 1 unverified imports/);
      result.passed.push('F02/F03/F04: strict metadata/numbers, reference bounds, factors, encoded and raster tampering, pinned attribution; rejected imports leave current records unchanged');
      result.passed.push('Historical calibration and explicit user/example origins survive version 2 export/import');
      await context.close();
    }
    {
      const { page, context } = await newPage();
      await page.locator('#observer').fill('RECOVERY_TEST');
      await page.locator('#sample-id').fill('recover_sample');
      await select(page, [0, 0, 3, 4]);
      await page.locator('#x2').fill('30'); await page.locator('#save-measurement').click();
      assert.equal(await page.locator('#observation-rows tr').count(), 10);
      assert.match(await page.locator('#notice').innerText(), /Apply the edited endpoints/);
      await select(page, [0, 0, 3, 4]); await page.locator('#save-measurement').click();
      await page.locator('#notes').fill('unfinished note');
      await select(page, [10, 10, 20, 20]); await page.locator('#undo').click();
      await page.locator('#x2').fill('123.4');
      await page.waitForFunction(() => document.getElementById('draft-status').textContent.includes('checkpointed'));
      const stored = await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('peer-draft-v1:')).map(key => sessionStorage.getItem(key)));
      assert.ok(stored.length); assert.ok(stored.every(text => !text.includes('base64,')));
      assert.equal(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; }), true);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => !document.getElementById('recover-draft').disabled);
      await page.locator('#recover-draft').click();
      await page.waitForFunction(() => document.querySelectorAll('#observation-rows tr').length === 11);
      assert.equal(await page.locator('#notes').inputValue(), 'unfinished note');
      assert.equal(await page.locator('#sample-id').inputValue(), 'recover_sample');
      assert.equal(await page.locator('#x2').inputValue(), '123.4');
      assert.match(await page.locator('#selection-state').innerText(), /second endpoint/);
      const { value, file } = await save(page, 'draft-v2.json');
      assert.equal(value.draft.points.length, 1);
      assert.equal(value.draft.form.notes, 'unfinished note');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelectorAll('#observation-rows tr').length === 10);
      await page.locator('#session-file').setInputFiles(file);
      await page.waitForFunction(() => document.querySelectorAll('#observation-rows tr').length === 11);
      assert.equal(await page.locator('#notes').inputValue(), 'unfinished note');
      await page.locator('#image-file').setInputFiles(path.join(root, 'assets/examplehuman-dna.png'));
      await page.waitForFunction(() => document.getElementById('mode-badge').textContent === 'YOUR IMAGE');
      assert.equal(await page.locator('#notes').inputValue(), '');
      assert.equal(await page.locator('#measurement-type').inputValue(), 'LENGTH');
      assert.equal(await page.locator('#known-length').inputValue(), '');
      assert.equal(await page.locator('#pixel-size').inputValue(), '');
      assert.equal(await page.locator('#observer').inputValue(), 'RECOVERY_TEST');
      assert.equal(await page.locator('#x1').inputValue(), '');
      result.passed.push('F06: pending typed fields/endpoints and unsaved records checkpoint/recover in the same tab, with no image autosave');
      result.passed.push('F06: session includes unfinished draft; new image resets image-specific fields and retains observer deliberately');
      await context.close();
    }
    {
      const { page, context } = await newPage();
      const fixture = await page.evaluate(() => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 3000;
        const ctx = canvas.getContext('2d'); const pixels = ctx.createImageData(3000, 3000);
        let seed = 28112026;
        for (let index = 0; index < pixels.data.length; index += 4) {
          for (let channel = 0; channel < 3; channel++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; pixels.data[index + channel] = seed >>> 24; }
          pixels.data[index + 3] = 255;
        }
        ctx.putImageData(pixels, 0, 0); return canvas.toDataURL('image/jpeg', .85);
      });
      const buffer = Buffer.from(fixture.split(',')[1], 'base64'); assert.ok(buffer.length < 20_000_000);
      await page.locator('#image-file').setInputFiles({ name: 'synthetic-roundtrip.jpg', mimeType: 'image/jpeg', buffer });
      await page.waitForFunction(() => document.getElementById('dimensions').textContent.includes('3000'));
      await page.locator('#observer').fill('SIZE_BOUNDARY_FIXTURE');
      await select(page, [0, 0, 3, 4]); await page.locator('#save-measurement').click();
      const { file, value } = await save(page, 'large-v2.json');
      assert.equal(value.image.src, fixture);
      assert.equal(value.image.encoded_sha256, crypto.createHash('sha256').update(buffer).digest('hex'));
      await page.locator('#session-file').setInputFiles(file);
      await page.waitForFunction(() => document.getElementById('notice').textContent.includes('Session restored'));
      assert.equal(await page.locator('#observation-rows tr').count(), 1);
      const normalized = await page.evaluate(async src => {
        const image = new Image(); image.src = src; await image.decode();
        const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0); return canvas.toDataURL('image/png');
      }, fixture);
      const legacy = structuredClone(value); legacy.version = 1; legacy.image.src = normalized;
      delete legacy.image.encoded_sha256; delete legacy.image.raster;
      assert.ok(Buffer.byteLength(JSON.stringify(legacy)) > 32_000_000);
      await importValue(page, legacy);
      await page.waitForFunction(() => document.getElementById('integrity-status').textContent.includes('Legacy session'));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('#integrity-status').scrollIntoViewIfNeeded();
      assert.equal(await page.locator('#integrity-status').isVisible(), true);
      assert.equal(await page.locator('#observation-rows tr').count(), 1);
      const upgraded = await save(page, 'legacy-large-upgraded-v2.json');
      assert.equal(upgraded.value.image.source_integrity, 'LEGACY_UNVERIFIED');
      await page.locator('#session-file').setInputFiles(upgraded.file);
      await page.waitForFunction(() => document.getElementById('notice').textContent.includes('Legacy session'));
      result.largeRoundtrip = { inputBytes: buffer.length, newExportBytes: (await fs.stat(file)).size, legacyBytes: Buffer.byteLength(JSON.stringify(legacy)), dimensions: [3000, 3000] };
      result.passed.push('F01: real 9 MP JPEG roundtrip preserves encoding, raster and records; formerly oversized legacy PNG session recovers with an unverified-source warning');
      await context.close();
    }
    assert.deepEqual(result.pageErrors, []);
    await fs.writeFile(path.join(output, 'browser-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    console.log('Browser artifacts (synthetic fixtures only): ' + output);
  } finally {
    await browser.close(); await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
