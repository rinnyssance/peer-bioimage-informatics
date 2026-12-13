import { test } from "node:test";
import assert from "node:assert/strict";
import { axisCalibration, calibratedArea, calibratedLength } from "./calibration.js";
import { background, channelImage, equalize, gaussian, median, normalize, quality, sharpen } from "./preprocess.js";
import { components, distanceMap, fillHoles, morph, otsu, outline, threshold, watershed } from "./segmentation.js";
import { checkDimensions, checkSettings, runWorkflow, WORKFLOWS } from "./workflows.js";

const u8 = (values) => Uint8Array.from(values);
const total = (values) => values.reduce((sum, value) => sum + value, 0);

function pixels(width, height, value) {
  return u8(Array.from({ length: width * height }, (_, i) => value(i % width, Math.floor(i / width))));
}

function rgba(data) {
  return Uint8ClampedArray.from({ length: data.length * 4 }, (_, i) =>
    i % 4 === 3 ? 255 : data[Math.floor(i / 4)]);
}

test("preprocessing preserves its input and has deterministic intensity conventions", () => {
  const dimensions = { width: 5, height: 5 };
  const input = pixels(5, 5, (x, y) => x === 2 && y === 2 ? 255 : 40);
  const flat = input.map(() => 40);
  assert.deepEqual(channelImage({ width: 1, height: 1, rgba: new Uint8ClampedArray([255, 0, 0, 255]) },
    { channel: "gray" }), u8([76]));
  assert.deepEqual(channelImage({ ...dimensions, rgba: rgba(input) }, { channel: "green" }), input);
  assert.deepEqual(median(input, dimensions, { radius: 1 }), flat);
  assert.deepEqual(gaussian(flat, dimensions, { sigma: 1 }), flat);
  const smoothed = gaussian(input, dimensions, { sigma: 1 });
  assert.ok(smoothed[12] > smoothed[11] && smoothed[11] > smoothed[0]);
  assert.equal(smoothed[11], smoothed[13]);
  assert.deepEqual(normalize(u8([10, 15, 20])), u8([0, 128, 255]));
  assert.deepEqual(background(flat, dimensions, { radius: 2, method: "subtract" }), flat.map(() => 128));
  assert.deepEqual(background(flat, dimensions, { radius: 2, method: "divide" }), flat);
  assert.deepEqual(sharpen(flat, dimensions, { sigma: 1, amount: 1 }), flat);
  const varied = pixels(33, 17, (x, y) => x + y);
  const mapped = equalize(varied, { width: 33, height: 17 }, { tile: 16, clip: 3 });
  assert.equal(mapped.length, varied.length);
  assert.notDeepEqual(mapped, varied);
  assert.deepEqual(quality(flat, dimensions), {
    laplacian_mean_square_dn2: 0, noise_proxy_dn: 0, saturated_fraction: 0,
  });
  assert.equal(quality(u8([0]), { width: 1, height: 1 }).noise_proxy_dn, null);
  assert.equal(input[12], 255);
});

test("thresholds preserve polarity, empty Otsu, and local contrast", () => {
  const data = u8([20, 20, 200, 200]);
  assert.equal(otsu(data), 20);
  assert.equal(otsu(u8([12, 12])), null);
  assert.deepEqual(threshold(data, { width: 4, height: 1 },
    { method: "otsu", polarity: "dark" }).pixels, u8([1, 1, 0, 0]));
  assert.deepEqual(threshold(u8([40, 40, 100, 40, 40]), { width: 5, height: 1 },
    { method: "adaptive", polarity: "bright", radius: 1, offset: 2 }).pixels, u8([0, 0, 1, 0, 0]));
  assert.deepEqual(threshold(data, { width: 4, height: 1 },
    { method: "manual", polarity: "bright", value: 20 }).pixels, u8([0, 0, 1, 1]));
  assert.deepEqual(threshold(u8([1]), { width: 1, height: 1 },
    { method: "otsu", polarity: "dark" }).pixels, u8([0]));
});

test("square morphology, dual-connectivity hole fills, and axial outlines", () => {
  const dimensions = { width: 7, height: 7 };
  const square = pixels(7, 7, (x, y) => Number(x >= 2 && x < 5 && y >= 2 && y < 5));
  const single = morph(square, dimensions, { operation: "erode", radius: 1 });
  assert.equal(total(single), 1);
  assert.equal(total(morph(square, dimensions, { operation: "dilate", radius: 1 })), 25);
  assert.equal(total(morph(square, dimensions, { operation: "gradient", radius: 1 })), 24);
  assert.deepEqual(morph(square, dimensions, { operation: "open", radius: 1 }), square);
  assert.equal(total(morph(single, dimensions, { operation: "open", radius: 1 })), 0);
  const ring = square.slice();
  ring[24] = 0;
  assert.deepEqual(morph(ring, dimensions, { operation: "close", radius: 1 }), square);
  assert.deepEqual(fillHoles(ring, dimensions, { connectivity: 4 }), square);
  const diagonalLeak = u8([0, 1, 1, 1, 0, 1, 1, 1, 1]);
  assert.equal(fillHoles(diagonalLeak, { width: 3, height: 3 }, { connectivity: 4 })[4], 0);
  assert.equal(fillHoles(diagonalLeak, { width: 3, height: 3 }, { connectivity: 8 })[4], 1);
  assert.equal(total(outline(square, dimensions)), 8);
});

test("connected components use the selected topology and markers split a touching pair", () => {
  const diagonal = u8([1, 0, 0, 1]), d = { width: 2, height: 2 };
  assert.deepEqual([...components(diagonal, d, { connectivity: 4 }).pixels], [1, 0, 0, 2]);
  assert.equal(components(diagonal, d, { connectivity: 8 }).count, 1);
  const dimensions = { width: 13, height: 7 };
  const touching = pixels(13, 7, (x, y) => Number(
    (x >= 1 && x <= 5 && y >= 1 && y <= 5) ||
    (x >= 7 && x <= 11 && y >= 1 && y <= 5) || (x === 6 && y === 3)));
  assert.equal(distanceMap(touching, dimensions)[3 * 13 + 3], 3);
  assert.equal(components(touching, dimensions, { connectivity: 4 }).count, 1);
  const result = watershed(touching, dimensions, { connectivity: 4, coreFraction: 0.9 });
  assert.equal(result.count, 2);
  assert.equal(result.pixels[3 * 13 + 3], 1);
  assert.equal(result.pixels[3 * 13 + 9], 2);
  assert.deepEqual(u8(result.pixels.map((label) => Number(label > 0))), touching);
});

test("axis-aware calibration and workflow snapshots are acquisition-bound", () => {
  const calibration = axisCalibration({ x: 500, y: 250, unit: "nm",
    method: "stage_micrometer", source: "Recorded fixture", imageId: "synthetic", checksum: "test" });
  assert.equal(calibratedLength(6, 16, calibration), 5);
  assert.equal(calibratedArea(24, calibration), 3);
  assert.equal(calibratedArea(24, null), null);
  assert.throws(() => axisCalibration({ x: 0, y: 1 }), /positive/);
  const width = 7, height = 7;
  const data = pixels(width, height, (x, y) => x >= 2 && x <= 4 && y >= 2 && y <= 4 ? 200 : 20);
  data[0] = 200;
  const original = rgba(data);
  const stages = new Map();
  const config = { ...WORKFLOWS.rim, sigma: 0, rimRadius: 1, threshold: "manual", value: 128 };
  const report = runWorkflow({ width, height, rgba: original }, config, {
    calibration, inspect: (name, view) => stages.set(name, view),
  });
  assert.equal(report.candidate_count, 1);
  assert.equal(total(stages.get("Candidate mask")), 9);
  assert.equal(total(stages.get("Boundary band")), 24);
  assert.equal(report.area_um2, 3);
  assert.equal(report.integrated_dn, 8 * 200 + 16 * 20);
  assert.equal(report.mean_dn, 80);
  assert.deepEqual(original, rgba(data));
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
  assert.deepEqual(JSON.parse(JSON.stringify(config)), report.config);
  assert.throws(() => checkSettings({ ...config, minArea: 3, maxArea: 2 }), /Minimum/);
  assert.throws(() => checkDimensions({ width: 4097, height: 1 }), /4096/);
});
