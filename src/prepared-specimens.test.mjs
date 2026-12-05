import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateCalibration } from "./core.js";
import {
  displayScaleBar,
  hasPreparedCalibration,
  preparedCalibration,
  preparedImageSource,
  preparedSpecimen,
  preparedSpecimens,
} from "./prepared-specimens.js";
import { inspectImage } from "./session.js";

test("all ten prepared fields have pinned raster files, licenses and usable dimensions", async () => {
  assert.equal(preparedSpecimens.length, 10);
  assert.equal(
    new Set(preparedSpecimens.map((specimen) => specimen.id)).size,
    10,
  );
  const root = new URL("../", import.meta.url);
  const { createHash } = await import("node:crypto");
  for (const specimen of preparedSpecimens) {
    const bytes = await readFile(new URL(specimen.path, root));
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      specimen.sha256,
    );
    assert.ok(specimen.width * specimen.height <= 4_000_000);
    assert.ok(preparedImageSource(specimen).includes(specimen.source.author));
    assert.ok(
      preparedImageSource(specimen).includes(specimen.source.licenseUrl),
    );
    assert.equal(specimen.annotations, null);
  }
});

test("a prepared ID cannot be paired with a different image file", async () => {
  const specimen = preparedSpecimens[0];
  await assert.rejects(
    inspectImage(
      {
        id: specimen.id,
        name: specimen.name,
        src: "data:image/jpeg;base64,/9j/",
      },
      () => assert.fail("Incorrect bytes must fail before raster decode"),
    ),
    /pinned image/,
  );
});

test("only the documented stem source bar establishes an automatic scale", () => {
  const specimen = preparedSpecimen("prepared-plant-stem");
  const { scale, calibrationId, reference } = preparedCalibration(specimen);
  assert.equal(scale, 1400 / 192);
  assert.doesNotThrow(() =>
    validateCalibration(reference, scale, calibrationId, specimen.id, specimen),
  );
  assert.equal(hasPreparedCalibration(specimen, scale, reference), true);
  assert.equal(
    hasPreparedCalibration(specimen, scale, {
      ...reference,
      source: "Other source",
    }),
    false,
  );
  assert.equal(
    preparedSpecimens.filter((item) => preparedCalibration(item)).length,
    1,
  );
});

test("a scale bar changes screen length with zoom and labels physical units", () => {
  assert.deepEqual(displayScaleBar(0.5, 1), { width: 100, label: "50 µm" });
  assert.deepEqual(displayScaleBar(0.5, 2), { width: 80, label: "20 µm" });
  assert.deepEqual(displayScaleBar(0.001, 1), { width: 100, label: "100 nm" });
  assert.deepEqual(displayScaleBar(10, 1), { width: 100, label: "1 mm" });
});
