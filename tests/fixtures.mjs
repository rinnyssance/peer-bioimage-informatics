import { readFileSync } from 'node:fs';

export const fixtureSrc = 'data:image/png;base64,' + readFileSync(new URL('../assets/examplehuman-dna.png', import.meta.url)).toString('base64');
export function imageFixture(overrides = {}) {
  return { id: 'i', name: 'Unit decoder fixture', src: fixtureSrc, example: false, width: 512, height: 512, ...overrides };
}
export function rowFixture(overrides = {}) {
  return {
    measurement_id: '1', sample_id: 'sample', image_id: 'i', cell_id: 'N01',
    observer: 'UNIT_TEST', observed_at: '2026-11-28T15:00:00.000Z',
    source: 'Unit test fixture; not biological observations',
    measurement_type: 'LENGTH', x1_px: 0, y1_px: 0, x2_px: 3, y2_px: 4, distance_px: 5,
    origin: 'USER_OBSERVATION', quality: 'USER_OBSERVED_UNREVIEWED', notes: '', ...overrides,
  };
}
// This stub isolates the codec's validation and hashing. Real decoding is covered
// by the browser suite, including the public image and a 9 MP synthetic JPEG.
export async function fixtureDecoder() {
  return { width: 512, height: 512, rgba: new Uint8Array(512 * 512 * 4) };
}
