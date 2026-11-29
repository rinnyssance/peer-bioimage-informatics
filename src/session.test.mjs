import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSession, validateCalibration, observationOrigin, calibration } from './core.js';
import { inspectImage, openSession, serializeSession, assertSessionSize } from './session.js';
import { LIMITS } from './session-limits.js';
import { imageFixture, rowFixture, fixtureDecoder } from '../tests/fixtures.mjs';

const dimensions = { width: 512, height: 512 };
const legacy = overrides => ({ version: 1, image: imageFixture(), rows: [rowFixture()], ...overrides });

test('F02: required identifiers and provenance cannot be omitted or blank', () => {
  for (const field of ['measurement_id', 'sample_id', 'image_id', 'cell_id', 'observer', 'observed_at', 'source']) {
    for (const invalid of [undefined, null, '', '  ', 7, {}]) {
      assert.throws(() => validateSession(legacy({ rows: [rowFixture({ [field]: invalid })] })));
    }
  }
});

test('F02: null, blank, numeric strings, NaN and infinity are not coordinates', () => {
  for (const field of ['x1_px', 'y1_px', 'x2_px', 'y2_px', 'distance_px']) {
    for (const invalid of [null, '', '3', undefined, NaN, Infinity, true]) {
      assert.throws(() => validateSession(legacy({ rows: [rowFixture({ [field]: invalid })] })));
    }
  }
  assert.throws(() => validateSession(legacy({ rows: [rowFixture({ x2_px: 512 })] })));
  assert.throws(() => validateSession(legacy({ rows: [rowFixture({ observed_at: '2026-02-30' })] })));
});

test('F03: active and historical reference endpoints must be inside the image', () => {
  const reference = { image_id: 'i', calibration_id: 'c', x1_px: 0, y1_px: 0, x2_px: 10000, y2_px: 0, known_length_um: 100 };
  assert.throws(() => validateSession(legacy({ rows: [], scale: .01, calibrationId: 'c', reference })));
  assert.throws(() => validateSession(legacy({ rows: [rowFixture({ um_per_px: .01, distance_um: .05, calibration_id: 'c', calibration_reference: JSON.stringify(reference) })] })));
  for (const value of [null, '200', -1, Infinity]) {
    assert.throws(() => validateCalibration({ ...reference, x2_px: value }, .5, 'c', 'i', dimensions));
  }
});

test('F03: inconsistent factors and redundant reference fields are rejected', () => {
  const reference = { image_id: 'i', calibration_id: 'c', x1_px: 0, y1_px: 0, x2_px: 200, y2_px: 0, known_length_um: 100 };
  assert.doesNotThrow(() => validateCalibration(reference, .5, 'c', 'i', dimensions));
  for (const ref of [{ ...reference, um_per_px: .25 }, { ...reference, reference_distance_px: 100 }]) {
    assert.throws(() => validateCalibration(ref, .5, 'c', 'i', dimensions));
  }
  assert.throws(() => validateCalibration(reference, .25, 'c', 'i', dimensions));
  const tiny = { method: 'pixel_size', image_id: 'i', calibration_id: 'c', entered_pixel_size: 1e-12, entered_unit: 'um' };
  assert.throws(() => validateCalibration(tiny, 2e-12, 'c', 'i', dimensions));
});

test('F01: save/import share the same byte budget, including larger legacy files', () => {
  assert.doesNotThrow(() => assertSessionSize(40_877_745));
  assert.doesNotThrow(() => assertSessionSize(LIMITS.sessionBytes));
  assert.throws(() => assertSessionSize(LIMITS.sessionBytes + 1));
  assert.throws(() => assertSessionSize(0));
});

test('F01/F04: version 2 retains the exact encoded image and roundtrips its hashes', async () => {
  const inspected = await inspectImage(imageFixture(), fixtureDecoder);
  const value = { version: 2, image: inspected.image, rows: [rowFixture()], scale: null, calibrationId: null, reference: null };
  const encoded = await serializeSession(value);
  const opened = await openSession(encoded, fixtureDecoder);
  assert.equal(opened.image.src, value.image.src);
  assert.equal(opened.image.encoded_sha256, value.image.encoded_sha256);
  assert.deepEqual(opened.image.raster, value.image.raster);
  assert.deepEqual(opened.session.rows, value.rows);
});

test('F04: modified encoded content or decoded raster is rejected before restoration', async () => {
  const inspected = await inspectImage(imageFixture(), fixtureDecoder);
  const value = { version: 2, image: inspected.image, rows: [rowFixture()] };
  const changedBytes = { ...value, image: { ...value.image, encoded_sha256: '0'.repeat(64) } };
  await assert.rejects(openSession(JSON.stringify(changedBytes), fixtureDecoder), /Encoded image/);
  const changedPixels = async () => {
    const result = await fixtureDecoder(); result.rgba[20] = 255; return result;
  };
  await assert.rejects(openSession(JSON.stringify(value), changedPixels), /Decoded image/);
  await assert.rejects(openSession(JSON.stringify({ ...value, image: { ...value.image, raster: { ...value.image.raster, width: 511 } } }), fixtureDecoder), /dimensions/);
});

test('F04: a forged built-in example flag cannot grant source attribution', async () => {
  await assert.rejects(inspectImage(imageFixture({ example: true }), fixtureDecoder), /pinned image/);
  const value = legacy({ rows: [rowFixture({ origin: 'AI_PREPARED_EXAMPLE' })] });
  await assert.rejects(openSession(JSON.stringify(value), fixtureDecoder), /pinned, content-verified/);
  const inspected = await inspectImage(imageFixture(), fixtureDecoder);
  await assert.rejects(serializeSession({ ...value, version: 2, image: inspected.image }), /pinned, content-verified/);
});

test('F03: extreme reference values cannot produce zero or infinite scale', () => {
  assert.throws(() => calibration(Number.MIN_VALUE, Number.MAX_VALUE), /supported range/);
  assert.throws(() => calibration(Number.MAX_VALUE, Number.MIN_VALUE), /supported range/);
  const reference = { method: 'pixel_size', image_id: 'i', calibration_id: 'large', entered_pixel_size: Number.MAX_VALUE, entered_unit: 'um' };
  assert.throws(() => validateSession(legacy({ rows: [rowFixture({ um_per_px: Number.MAX_VALUE, distance_um: 1, calibration_id: 'large', calibration_reference: reference })] })), /Computed Physical distance/);
  assert.throws(() => validateSession(legacy({ rows: [rowFixture({ observed_at: '2026-02-30T12:00:00Z' })] })), /Observation date/);
});

test('legacy valid sessions keep values and warn rather than inventing raster provenance', async () => {
  const value = legacy();
  const opened = await openSession(JSON.stringify(value), fixtureDecoder);
  assert.equal(opened.image.source_integrity, 'LEGACY_UNVERIFIED');
  assert.match(opened.warning, /no integrity anchor/);
  assert.deepEqual(opened.session.rows[0], value.rows[0]);
  const text = await serializeSession({ ...opened.session, version: 2 });
  assert.equal((await openSession(text, fixtureDecoder)).image.source_integrity, 'LEGACY_UNVERIFIED');
});

test('historical calibrations are immutable when a different scale is active', async () => {
  const oldRef = { method: 'reference_line', image_id: 'i', calibration_id: 'old', x1_px: 0, y1_px: 0, x2_px: 200, y2_px: 0, known_length_um: 100 };
  const newRef = { method: 'pixel_size', image_id: 'i', calibration_id: 'new', entered_pixel_size: .25, entered_unit: 'um' };
  const row = rowFixture({ um_per_px: .5, distance_um: 2.5, calibration_id: 'old', calibration_reference: JSON.stringify(oldRef) });
  const value = legacy({ rows: [row], scale: .25, calibrationId: 'new', reference: newRef });
  const before = JSON.stringify(value);
  const opened = await openSession(before, fixtureDecoder);
  assert.equal(opened.session.rows[0].distance_um, 2.5);
  assert.equal(opened.session.rows[0].um_per_px, .5);
  assert.equal(opened.session.scale, .25);
  assert.equal(JSON.stringify(value), before);
});

test('origin is distinct from the observer name and never invents human collection', () => {
  assert.equal(observationOrigin(rowFixture({ observer: 'AI_PREPARED_DEMONSTRATION' })), 'USER_OBSERVATION');
  assert.equal(observationOrigin({ observer: 'unknown' }), 'IMPORTED_UNVERIFIED');
});
