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
  return knownUm/referencePx;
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
export function validateSession(value) {
  if(value?.version!==1||!Array.isArray(value.rows)||value.rows.length>10000)throw new Error('Unsupported or oversized session.');
  if(!value.image||!/^data:image\/(png|jpeg);base64,/.test(value.image.src)||value.image.src.length>30000000)throw new Error('Session needs a valid PNG or JPEG image.');
  const checkReference=(ref,scale,id)=>{
    if(!ref||ref.image_id!==value.image.id||ref.calibration_id!==id)throw new Error('Calibration reference does not match the image or identifier.');
    if(ref.method==='pixel_size'){
      const expected=pixelSize(Number(ref.entered_pixel_size),ref.entered_unit);
      if(Math.abs(expected-scale)>Math.max(1e-12,expected*1e-10))throw new Error('Scale does not match the recorded pixel size.');
      return;
    }
    if(ref.method&&ref.method!=='reference_line')throw new Error('Unknown calibration method.');
    const length=distance([Number(ref.x1_px),Number(ref.y1_px)],[Number(ref.x2_px),Number(ref.y2_px)]);
    const expected=calibration(length,Number(ref.known_length_um));
    if(Math.abs(expected-scale)>1e-10)throw new Error('Scale does not match the recorded reference.');
  };
  if(value.scale!==null&&value.scale!==undefined){
    if(!Number.isFinite(value.scale)||value.scale<=0)throw new Error('Invalid active calibration.');
    checkReference(value.reference,value.scale,value.calibrationId);
  }
  const ids=new Set();
  for(const row of value.rows) {
    if(!row.measurement_id||ids.has(row.measurement_id)) throw new Error('Missing or duplicate measurement ID.');
    ids.add(row.measurement_id);
    if(!['LENGTH','WIDTH'].includes(row.measurement_type)||row.image_id!==value.image.id)throw new Error('Invalid measurement type or image association.');
    const points=['x1_px','y1_px','x2_px','y2_px'].map(k=>Number(row[k]));
    if(!points.every(Number.isFinite))throw new Error('Invalid endpoints.');
    const expected=distance(points.slice(0,2),points.slice(2));
    if(!Number.isFinite(Number(row.distance_px))||Math.abs(expected-Number(row.distance_px))>1e-7)throw new Error('A saved distance does not match its endpoints.');
    if(row.um_per_px!==null&&row.um_per_px!==''&&row.um_per_px!==undefined) {
      const scale=Number(row.um_per_px);
      if(!Number.isFinite(scale)||scale<=0||!row.calibration_id||!Number.isFinite(Number(row.distance_um))||Math.abs(expected*scale-Number(row.distance_um))>1e-7)throw new Error('Invalid saved calibration.');
      checkReference(JSON.parse(row.calibration_reference||'null'),scale,row.calibration_id);
    } else if(row.distance_um!==null&&row.distance_um!==''&&row.distance_um!==undefined)throw new Error('Physical distance needs calibration.');
  }
  return value;
}
