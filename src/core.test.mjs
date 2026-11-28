import test from 'node:test';
import assert from 'node:assert/strict';
import {distance,toImagePoint,calibration,pixelSize,pairMeasurements,csv,summarize,validateSession} from './core.js';
test('distance is independent of endpoint direction and handles fractional coordinates',()=>{
  assert.equal(distance([0,0],[3,4]),5);assert.equal(distance([3,4],[0,0]),5);
  assert.equal(distance([50,66.5],[56,74.5]),10);
  assert.throws(()=>distance([1,1],[1,1]));assert.throws(()=>distance([NaN,0],[1,1]));
});
test('screen mapping accounts for resize and canvas offset',()=>{
  assert.deepEqual(toImagePoint(266,276,{left:10,top:20,width:1024,height:1024},512,512),[128,128]);
  assert.deepEqual(toImagePoint(5,15,{left:10,top:20,width:512,height:512},512,512),[0,0]);
});
test('calibration is explicit and rejects invalid values',()=>{
  assert.equal(calibration(200,100)*50,25);
  for(const v of [0,-1,Infinity,NaN]) assert.throws(()=>calibration(200,v));
});
test('pairing distinguishes samples and flags repeated types',()=>{
  const row={sample_id:'a',image_id:'i',cell_id:'N01',measurement_type:'LENGTH',distance_px:15};
  const width={...row,measurement_type:'WIDTH',distance_px:10};
  assert.equal(pairMeasurements([row,width])[0].aspect_ratio,1.5);
  assert.equal(pairMeasurements([row,row,width])[0].aspect_ratio,null);
  assert.equal(pairMeasurements([row,{...width,sample_id:'b'}]).length,2);
});
test('CSV quotes text and protects formula cells without changing numbers',()=>{
  assert.equal(csv([{id:'=1+1',n:-2,note:'a,"b"'}],['id','n','note']),'"id","n","note"\r\n"\'=1+1","-2","a,""b"""');
});
test('summary leaves missing values unavailable',()=>{
  assert.deepEqual(summarize(['',null,2,4]),{count:2,mean:3,median:3,min:2,max:4});
  assert.equal(summarize([]).mean,null);
});
test('session import verifies derived distances and identifiers',()=>{
  const session={version:1,image:{id:'i',src:'data:image/png;base64,abc'},rows:[{measurement_id:'1',image_id:'i',measurement_type:'LENGTH',x1_px:0,y1_px:0,x2_px:3,y2_px:4,distance_px:5}]};
  assert.equal(validateSession(session),session);
  assert.throws(()=>validateSession({...session,rows:[{...session.rows[0],distance_px:9}]}));
  assert.throws(()=>validateSession({...session,rows:[session.rows[0],session.rows[0]]}));
});
test('session scales must retain their original reference and image association',()=>{
  const reference={image_id:'i',calibration_id:'c',x1_px:0,y1_px:0,x2_px:200,y2_px:0,known_length_um:100};
  const session={version:1,image:{id:'i',src:'data:image/png;base64,abc'},scale:.5,calibrationId:'c',reference,rows:[]};
  assert.equal(validateSession(session),session);
  assert.throws(()=>validateSession({...session,scale:2}));
  assert.throws(()=>validateSession({...session,reference:{...reference,image_id:'another'}}));
});
test('pixel size supports micrometers and nanometers without guessing magnification',()=>{
  assert.equal(pixelSize(.5,'um'),.5);
  assert.equal(pixelSize(500,'nm'),.5);
  for(const value of [0,-1,NaN,Infinity])assert.throws(()=>pixelSize(value));
  assert.throws(()=>pixelSize(1,'magnification'));
});
test('direct pixel size restores alongside older line-calibrated observations',()=>{
  const direct={image_id:'i',calibration_id:'d',method:'pixel_size',entered_pixel_size:500,entered_unit:'nm',source:'Image metadata'};
  const line={image_id:'i',calibration_id:'c',x1_px:0,y1_px:0,x2_px:200,y2_px:0,known_length_um:100};
  const row={measurement_id:'1',image_id:'i',measurement_type:'LENGTH',x1_px:0,y1_px:0,x2_px:50,y2_px:0,distance_px:50,distance_um:25,um_per_px:.5,calibration_id:'c',calibration_reference:JSON.stringify(line)};
  const session={version:1,image:{id:'i',src:'data:image/png;base64,abc'},scale:.5,calibrationId:'d',reference:direct,rows:[row]};
  assert.equal(validateSession(session),session);
  assert.throws(()=>validateSession({...session,reference:{...direct,entered_pixel_size:1000}}));
});
