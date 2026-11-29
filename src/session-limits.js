// One contract for browser upload, session export/import and regression tests.
export const LIMITS = Object.freeze({
  uploadBytes: 20_000_000,
  imageBytes: 64_000_000,
  sessionBytes: 96_000_000,
  pixels: 40_000_000,
  side: 32_767,
  rows: 10_000,
  draftBytes: 2_000_000,
});

export const EXAMPLE_IDENTITY = Object.freeze({
  id: 'examplehuman_D03f00_d0',
  width: 512,
  height: 512,
  encodedSha256: '40b323f8d2b24a1723d71a545302a31627b460d3e25712e17d8e54b54dde3a92',
  rasterSha256: 'af65b2dce457100cbe9270061b03e3982e79734b091527346f584d367652ecaf',
  originalSha256: '2751ba667c4067c5d30817cff004aa06f6f6287f1cdbb5b8c9c6a500308cb456',
  source: 'https://raw.githubusercontent.com/CellProfiler/examples/4972b59e670a4ae96c3d453803c92eeff378d054/ExampleHuman/images/AS_09125_050116030001_D03f00d0.tif',
});
