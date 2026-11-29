import test from 'node:test';
import assert from 'node:assert/strict';
import { imageFormDefaults, createCheckpoint, writeCheckpoint, readCheckpoint, validateDraft } from './drafts.js';
import { inspectImage, openSession, serializeSession } from './session.js';
import { imageFixture, rowFixture, fixtureDecoder } from '../tests/fixtures.mjs';

function storageFixture(failWrites = false) {
  const values = new Map();
  return { get length() { return values.size; }, key: index => [...values.keys()][index],
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { if (failWrites) throw new Error('quota'); values.set(key, value); },
    removeItem: key => values.delete(key) };
}

test('F06: new image clears notes, type, calibration inputs and points, retaining observer deliberately', () => {
  const form = imageFormDefaults({ observer: 'LEARNER' });
  assert.equal(form.observer, 'LEARNER'); assert.equal(form.notes, '');
  assert.equal(form['measurement-type'], 'LENGTH'); assert.equal(form['known-length'], '');
  assert.equal(form['pixel-size'], ''); assert.equal(form['calibration-source'], '');
  assert.equal(form.x1, ''); assert.equal(form['cell-id'], 'N01');
});

test('F06: pending endpoints, incomplete fields and records recover without autosaving image pixels', async () => {
  const inspected = await inspectImage(imageFixture(), fixtureDecoder);
  const session = { version: 2, image: inspected.image, rows: [rowFixture()] };
  const draft = { points: [[1, 2]], form: { ...imageFormDefaults(), notes: 'unfinished note', x2: '123.4' } };
  const storage = storageFixture();
  writeCheckpoint(storage, session, draft);
  const recovered = readCheckpoint(storage, inspected.image);
  assert.deepEqual(recovered.draft, draft);
  assert.deepEqual(recovered.session.rows, session.rows);
  assert.equal('src' in recovered.session.image, false);
  assert.equal(JSON.stringify(recovered).includes('base64'), false);
  assert.equal(readCheckpoint(storage, { ...inspected.image, raster: { ...inspected.image.raster, sha256: '0'.repeat(64) } }), null);
});

test('F06: a full session export also preserves the unfinished draft', async () => {
  const inspected = await inspectImage(imageFixture(), fixtureDecoder);
  const draft = { points: [[0, 0], [3, 4]], form: { ...imageFormDefaults(), observer: 'LEARNER', notes: 'pending, not saved' } };
  const text = await serializeSession({ version: 2, image: inspected.image, rows: [], draft });
  assert.deepEqual((await openSession(text, fixtureDecoder)).session.draft, draft);
});

test('F06: invalid draft coordinates and storage failure are explicit, without losing old records', async () => {
  const inspected = await inspectImage(imageFixture(), fixtureDecoder);
  const session = { version: 2, image: inspected.image, rows: [rowFixture()] };
  const draft = { points: [], form: imageFormDefaults() };
  assert.throws(() => validateDraft({ ...draft, points: [[null, 0]] }, inspected.image.raster));
  assert.throws(() => validateDraft({ ...draft, points: [[512, 0]] }, inspected.image.raster));
  assert.throws(() => writeCheckpoint(storageFixture(true), session, draft), /could not save/);
  assert.equal(session.rows.length, 1);
  assert.equal(createCheckpoint(session, draft).version, 1);
});
