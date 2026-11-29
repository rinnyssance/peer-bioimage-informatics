import { validateDimensions } from './core.js';

export const assetPath = (path) => import.meta.env.BASE_URL + path;
export const number = (value, digits = 2) =>
  value === null || value === undefined || value === ''
    ? '—'
    : Number(value).toLocaleString(undefined, {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      });
export const OBSERVATION_FIELDS = [
  'measurement_id',
  'sample_id',
  'image_id',
  'cell_id',
  'object_type',
  'measurement_type',
  'x1_px',
  'y1_px',
  'x2_px',
  'y2_px',
  'distance_px',
  'um_per_px',
  'distance_um',
  'calibration_id',
  'calibration_reference',
  'observed_at',
  'origin',
  'observer',
  'quality',
  'notes',
  'source',
];

export async function decodeRaster(src) {
  const bitmap = new Image();
  bitmap.src = src;
  await bitmap.decode();
  const dimensions = validateDimensions({
    width: bitmap.naturalWidth,
    height: bitmap.naturalHeight,
  });
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot create the image raster.');
  context.drawImage(bitmap, 0, 0);
  return {
    bitmap,
    ...dimensions,
    rgba: context.getImageData(0, 0, canvas.width, canvas.height).data,
  };
}

export function readDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The image could not be read.'));
    reader.readAsDataURL(blob);
  });
}

export function download(content, name, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
