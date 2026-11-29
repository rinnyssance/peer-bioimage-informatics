import { LIMITS } from './session-limits.js';

export function distance(a,b) {
  if (![...a,...b].every(Number.isFinite)) throw new Error('Coordinates must be finite.');
  const value=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(value<=0) throw new Error('Choose two different points.');
  return value;
}
export function toImagePoint(clientX,clientY,rect,width,height) {
  if(rect.width<=0||rect.height<=0) throw new Error('Image is not visible.');
  return [Math.max(0,Math.min(width-1,(clientX-rect.left)*width/rect.width)), Math.max(0,Math.min(height-1,(clientY-rect.top)*height/rect.height))];
}
export function calibration(referencePx,knownUm) {
  if(!Number.isFinite(referencePx)||referencePx<=0||!Number.isFinite(knownUm)||knownUm<=0) throw new Error('Reference distance and known length must be positive.');
  const scale=knownUm/referencePx;
  if(!Number.isFinite(scale)||scale<=0) throw new Error('Calibration factor is outside the supported range.');
  return scale;
}
export function pixelSize(value,unit='um') {
  if(!['um','nm'].includes(unit))throw new Error('Choose µm/px or nm/px.');
  const scale=calibration(1,value)*(unit==='nm'?.001:1);
  if(!Number.isFinite(scale)||scale<=0)throw new Error('Pixel size is outside the supported range.');
  return scale;
}
export function pairMeasurements(rows) {
  const groups=new Map();
  for(const row of rows) {
    const key=JSON.stringify([row.sample_id,row.image_id,row.cell_id]);
    if(!groups.has(key)) groups.set(key,{sample_id:row.sample_id,image_id:row.image_id,cell_id:row.cell_id,LENGTH:[],WIDTH:[]});
    groups.get(key)[row.measurement_type]?.push(row);
  }
  return [...groups.values()].map(group=>{
    const paired=group.LENGTH.length===1&&group.WIDTH.length===1;
    const l=Number(group.LENGTH[0]?.distance_px),w=Number(group.WIDTH[0]?.distance_px);
    return {...group,aspect_ratio:paired&&l>0&&w>0?l/w:null,status:paired?'Paired':group.LENGTH.length>1||group.WIDTH.length>1?'Repeated type — review':'Missing pair'};
  });
}
export function summarize(values) {
  const valid=values.filter(v=>v!==null&&v!==undefined&&v!=='').map(Number).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!valid.length)return {count:0,mean:null,median:null,min:null,max:null};
  const n=valid.length;
  return {count:n,mean:valid.reduce((a,b)=>a+b,0)/n,median:n%2?valid[(n-1)/2]:(valid[n/2-1]+valid[n/2])/2,min:valid[0],max:valid[n-1]};
}
export function csv(rows,fields) {
  const quote=value=>{
    let text=String(value??'');
    // Preserve numeric negatives while protecting spreadsheet text from formulas.
    if(typeof value!=='number'&&/^[\s]*[=+@-]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  return [fields.map(quote).join(','),...rows.map(row=>fields.map(field=>quote(row[field])).join(','))].join('\r\n');
}
// Validation never coerces missing scientific values into numeric zero.
export function validateDimensions({ width, height }) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > LIMITS.side || height > LIMITS.side || width * height > LIMITS.pixels) {
    throw new Error('Image dimensions exceed the supported 40 MP / 32767-pixel-side limits.');
  }
  return { width, height };
}

function requiredText(value, label, max = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new Error(`${label} must be nonempty text (at most ${max} characters).`);
  }
}

function finiteNumber(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite JSON number, not null or text.`);
  }
}

function positive(value, label) {
  finiteNumber(value, label);
  if (value <= 0) throw new Error(`${label} must be positive.`);
}

function sameNumber(actual, expected, label) {
  finiteNumber(actual, label);
  finiteNumber(expected, 'Computed ' + label);
  const tolerance = Math.max(Number.MIN_VALUE, Math.abs(expected) * 1e-10);
  if (Math.abs(actual - expected) > tolerance) throw new Error(`${label} is inconsistent with its recorded inputs.`);
}

export function validatePoint(x, y, dimensions) {
  finiteNumber(x, 'X coordinate');
  finiteNumber(y, 'Y coordinate');
  if (x < 0 || y < 0 || x >= dimensions.width || y >= dimensions.height) {
    throw new Error('Endpoint outside the original image.');
  }
}

export function validateCalibration(ref, scale, id, imageId, dimensions) {
  positive(scale, 'Calibration factor');
  requiredText(id, 'Calibration ID');
  if (!ref || typeof ref !== 'object' || Array.isArray(ref) ||
      ref.image_id !== imageId || ref.calibration_id !== id) {
    throw new Error('Calibration reference does not match the image or identifier.');
  }
  let expected;
  if (ref.method === 'pixel_size') {
    positive(ref.entered_pixel_size, 'Entered pixel size');
    expected = pixelSize(ref.entered_pixel_size, ref.entered_unit);
  } else {
    if (ref.method && ref.method !== 'reference_line') throw new Error('Unknown calibration method.');
    validatePoint(ref.x1_px, ref.y1_px, dimensions);
    validatePoint(ref.x2_px, ref.y2_px, dimensions);
    const length = distance([ref.x1_px, ref.y1_px], [ref.x2_px, ref.y2_px]);
    positive(ref.known_length_um, 'Known reference length');
    expected = calibration(length, ref.known_length_um);
    if ('reference_distance_px' in ref) sameNumber(ref.reference_distance_px, length, 'Reference pixel distance');
  }
  positive(expected, 'Computed calibration factor');
  sameNumber(scale, expected, 'Calibration factor');
  if ('um_per_px' in ref) sameNumber(ref.um_per_px, expected, 'Reference calibration factor');
  if ('source' in ref && typeof ref.source !== 'string') throw new Error('Calibration source must be text.');
}

export function observationOrigin(row) {
  if (row.origin) return row.origin;
  // Legacy classifications are assertions in the file, not proof of authorship.
  return row.observer === 'AI_PREPARED_DEMONSTRATION' && row.quality === 'ILLUSTRATIVE_UNREVIEWED'
    ? 'AI_PREPARED_EXAMPLE' : row.quality === 'USER_OBSERVED_UNREVIEWED' ? 'USER_OBSERVATION' : 'IMPORTED_UNVERIFIED';
}

export function validateObservation(row, { imageId, dimensions, version = 2 }) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid observation record.');
  for (const key of ['measurement_id', 'sample_id', 'image_id', 'cell_id', 'observer', 'source']) {
    requiredText(row[key], key, key === 'source' ? 10000 : 1000);
  }
  requiredText(row.observed_at, 'Observation date');
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(row.observed_at) ||
      !Number.isFinite(Date.parse(row.observed_at)) ||
      new Date(row.observed_at.slice(0, 10)).toISOString().slice(0, 10) !== row.observed_at.slice(0, 10)) {
    throw new Error('Observation date must be a valid ISO date or timestamp with timezone.');
  }
  if (row.image_id !== imageId) throw new Error('Observation belongs to a different image.');
  if (!['LENGTH', 'WIDTH'].includes(row.measurement_type)) throw new Error('Invalid measurement type.');
  if ((version === 2 || row.origin !== undefined) &&
      !['AI_PREPARED_EXAMPLE', 'USER_OBSERVATION', 'IMPORTED_UNVERIFIED'].includes(row.origin)) {
    throw new Error('Invalid or missing observation origin.');
  }
  if ('notes' in row && (typeof row.notes !== 'string' || row.notes.length > 10000)) throw new Error('Observation notes must be text.');
  validatePoint(row.x1_px, row.y1_px, dimensions);
  validatePoint(row.x2_px, row.y2_px, dimensions);
  const expected = distance([row.x1_px, row.y1_px], [row.x2_px, row.y2_px]);
  sameNumber(row.distance_px, expected, 'Pixel distance');
  if (row.um_per_px !== null && row.um_per_px !== '' && row.um_per_px !== undefined) {
    positive(row.um_per_px, 'Saved calibration factor');
    sameNumber(row.distance_um, expected * row.um_per_px, 'Physical distance');
    let reference;
    try { reference = typeof row.calibration_reference === 'string' ? JSON.parse(row.calibration_reference) : row.calibration_reference; }
    catch { throw new Error('Invalid saved calibration JSON.'); }
    validateCalibration(reference, row.um_per_px, row.calibration_id, imageId, dimensions);
  } else {
    for (const key of ['distance_um', 'calibration_id', 'calibration_reference']) {
      if (row[key] !== null && row[key] !== '' && row[key] !== undefined) {
        throw new Error('Physical values or calibration provenance require a saved calibration factor.');
      }
    }
  }
  return row;
}

export function validateSession(value, decodedDimensions) {
  if (!value || ![1, 2].includes(value.version) || !Array.isArray(value.rows) || value.rows.length > LIMITS.rows) {
    throw new Error('Unsupported session version or observation count (maximum 10000).');
  }
  if (!value.image || typeof value.image.src !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(value.image.src)) {
    throw new Error('Session needs a PNG or JPEG image.');
  }
  requiredText(value.image.id, 'Image ID');
  const dimensions = validateDimensions(decodedDimensions || value.image.raster || value.image);
  if (value.scale !== null && value.scale !== undefined) {
    validateCalibration(value.reference, value.scale, value.calibrationId, value.image.id, dimensions);
  } else if (value.reference != null || value.calibrationId != null) {
    throw new Error('Active calibration provenance requires an active scale.');
  }
  const ids = new Set();
  for (const row of value.rows) {
    validateObservation(row, { imageId: value.image.id, dimensions, version: value.version });
    if (ids.has(row.measurement_id)) throw new Error('Duplicate measurement ID.');
    ids.add(row.measurement_id);
  }
  return value;
}
