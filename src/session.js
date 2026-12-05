import { LIMITS, EXAMPLE_IDENTITY } from './session-limits.js';
import { observationOrigin, validateDimensions, validateSession } from './core.js';
import { validateDraft } from './drafts.js';
import { validateDisplayRecipe } from './display-recipe.js';
import { preparedSpecimen, preparedImageSource } from './prepared-specimens.js';

const SHA256 = /^[a-f0-9]{64}$/;
export const sessionByteLength = text => new TextEncoder().encode(text).byteLength;

export function assertSessionSize(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > LIMITS.sessionBytes) {
    throw new Error('Session exceeds the shared 96 MB save/import limit. No current work was replaced.');
  }
}

export function imageBytes(src) {
  const match = typeof src === 'string' && src.match(/^data:image\/(png|jpeg);base64,/);
  if (!match) throw new Error('Session needs an embedded PNG or JPEG image.');
  const payload = src.slice(match[0].length);
  if (payload.length > Math.ceil(LIMITS.imageBytes / 3) * 4 + 4) throw new Error('Encoded image exceeds the 64 MB session-image limit.');
  if (!payload.length || payload.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(payload) || !/^[^=]*={0,2}$/.test(payload)) {
    throw new Error('Invalid image base64 encoding.');
  }
  let binary;
  try { binary = atob(payload); } catch { throw new Error('Invalid image base64 encoding.'); }
  if (binary.length > LIMITS.imageBytes) throw new Error('Encoded image exceeds the 64 MB session-image limit.');
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (match[1] === 'png' ? !png : !jpeg) throw new Error('Image format does not match its PNG/JPEG declaration.');
  return bytes;
}

export async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
}

// The decoder is supplied by the browser; unit tests can isolate this contract.
export async function inspectImage(info, decodeRaster, { requireDigests = false, legacy = false } = {}) {
  if (!info || typeof info.id !== 'string' || !info.id.trim() || typeof info.name !== 'string' || !info.name.trim()) {
    throw new Error('Image ID and filename/name are required.');
  }
  const bytes = imageBytes(info.src);
  const encodedSha = await sha256(bytes);
  if (requireDigests && (!SHA256.test(info.encoded_sha256 || '') || !SHA256.test(info.raster?.sha256 || ''))) {
    throw new Error('Version 2 requires encoded-image and decoded-raster SHA-256 records.');
  }
  if (info.encoded_sha256 !== undefined && info.encoded_sha256 !== encodedSha) {
    throw new Error('Encoded image content does not match its saved SHA-256.');
  }
  const prepared = preparedSpecimen(info.id);
  if (prepared && prepared.sha256 !== encodedSha) {
    throw new Error('The prepared specimen does not match its pinned image content.');
  }
  const decoded = await decodeRaster(info.src);
  const dimensions = validateDimensions(decoded);
  if (prepared && (dimensions.width !== prepared.width || dimensions.height !== prepared.height)) {
    throw new Error('The prepared specimen does not match its documented raster dimensions.');
  }
  if (!(decoded.rgba instanceof Uint8Array || decoded.rgba instanceof Uint8ClampedArray) ||
      decoded.rgba.byteLength !== dimensions.width * dimensions.height * 4) {
    throw new Error('Decoder did not return the complete original-size RGBA raster.');
  }
  const rasterSha = await sha256(decoded.rgba);
  if (info.raster && (info.raster.width !== dimensions.width || info.raster.height !== dimensions.height || info.raster.sha256 !== rasterSha)) {
    throw new Error('Decoded image pixels/dimensions do not match the saved raster record.');
  }
  const matchesExample = dimensions.width === EXAMPLE_IDENTITY.width && dimensions.height === EXAMPLE_IDENTITY.height && rasterSha === EXAMPLE_IDENTITY.rasterSha256;
  const claimsExample = info.example === true || info.id === EXAMPLE_IDENTITY.id;
  if (claimsExample && (!matchesExample || info.sha256 !== EXAMPLE_IDENTITY.originalSha256 || info.source !== EXAMPLE_IDENTITY.source)) {
    throw new Error('The claimed built-in example does not match its pinned image content and source.');
  }
  const sourceStatus = claimsExample ? 'PINNED_EXAMPLE' : prepared ? 'PINNED_PREPARED' : legacy || info.source_integrity === 'LEGACY_UNVERIFIED' ? 'LEGACY_UNVERIFIED' : 'USER_SUPPLIED';
  return {
    bitmap: decoded.bitmap,
    image: {
      ...info,
      ...(prepared && { name: prepared.name, source: preparedImageSource(prepared) }),
      example: claimsExample && matchesExample,
      encoded_sha256: encodedSha,
      raster: { ...dimensions, sha256: rasterSha, format: 'RGBA8_BROWSER_DECODED' },
      source_integrity: sourceStatus,
    },
    warning: sourceStatus === 'LEGACY_UNVERIFIED'
      ? 'Legacy session: its original raster had no integrity anchor. Current pixels are recorded, but original source attribution remains unverified.' : '',
  };
}

export async function openSession(text, decodeRaster) {
  assertSessionSize(sessionByteLength(text));
  let value;
  try { value = JSON.parse(text); } catch { throw new Error('Session is not valid JSON.'); }
  if (![1, 2].includes(value?.version)) throw new Error('Unsupported session version.');
  if (value.display_recipe !== undefined) value.display_recipe = validateDisplayRecipe(value.display_recipe);
  const inspected = await inspectImage(value.image, decodeRaster, { requireDigests: value.version === 2, legacy: value.version === 1 });
  validateSession(value, inspected.image.raster);
  if (value.draft !== undefined) validateDraft(value.draft, inspected.image.raster);
  const rows = value.rows.map(row => ({ ...row, origin: observationOrigin(row) }));
  if (rows.some(row => row.origin === 'AI_PREPARED_EXAMPLE') && !inspected.image.example) {
    throw new Error('AI example observations require the pinned, content-verified example image.');
  }
  return { ...inspected, session: { ...value, image: inspected.image, rows } };
}

export async function serializeSession(value) {
  if (value.version !== 2) throw new Error('New exports must use session version 2.');
  if (value.display_recipe !== undefined) validateDisplayRecipe(value.display_recipe);
  validateSession(value, value.image?.raster);
  if (value.rows.some(row => observationOrigin(row) === 'AI_PREPARED_EXAMPLE') && !value.image.example) {
    throw new Error('AI example observations require the pinned, content-verified example image.');
  }
  if (value.draft !== undefined) validateDraft(value.draft, value.image.raster);
  if (!SHA256.test(value.image.raster?.sha256 || '') || !SHA256.test(value.image.encoded_sha256 || '')) {
    throw new Error('Image integrity records are missing.');
  }
  if (await sha256(imageBytes(value.image.src)) !== value.image.encoded_sha256) throw new Error('Image bytes changed before export.');
  const text = JSON.stringify(value, null, 2);
  assertSessionSize(sessionByteLength(text));
  return text;
}
