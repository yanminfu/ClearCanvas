import {test} from 'node:test';import assert from 'node:assert/strict';
import {inpaintPixels} from '../lib/inpaint-core';
import {POST} from '../app/api/remove-watermark/route';
import {removeWatermark} from '../lib/watermark-engine';
test('masked area repaired from boundary; unselected pixels and source remain intact',()=>{const w=9,h=7,n=w*h,s=new Uint8ClampedArray(n*4),m=new Uint8ClampedArray(n*4);for(let p=0;p<n;p++)s.set([42,87,123,255],p*4);for(let y=2;y<5;y++)for(let x=3;x<6;x++){const p=y*w+x;s.set([255,0,0,255],p*4);m[p*4]=255;}const original=new Uint8ClampedArray(s),o=inpaintPixels(s,m,w,h);assert.equal(o.length,s.length);for(let p=0;p<n;p++)assert.deepEqual([...o.slice(p*4,p*4+4)],[42,87,123,255]);assert.deepEqual(s,original);});
test('empty mask and all-image mask produce actionable errors',()=>{assert.throws(()=>inpaintPixels(new Uint8ClampedArray(16),new Uint8ClampedArray(16),2,2),/涂抹/);assert.throws(()=>inpaintPixels(new Uint8ClampedArray(16),new Uint8ClampedArray(16).fill(255),2,2),/保留/);});
test('transparent unselected pixels stay unchanged',()=>{const s=new Uint8ClampedArray([5,6,7,0,90,90,90,255,5,6,7,0]);const m=new Uint8ClampedArray(12);m[4]=255;assert.deepEqual([...inpaintPixels(s,m,3,1)],[5,6,7,0,5,6,7,0,5,6,7,0]);});
test('API rejects malformed input before calling upstream',async()=>{const f=new FormData();f.set('image',new Blob(['not png']),'image.png');f.set('mode','manual');const r=await POST(new Request('http://localhost/api/remove-watermark',{method:'POST',body:f}));assert.equal(r.status,400);});
test('auto mode never silently claims detection',async()=>{delete process.env.MASK_DETECTOR_URL;await assert.rejects(()=>removeWatermark(Buffer.from('x'),undefined,'auto','iopaint'),/自动检测/);});
