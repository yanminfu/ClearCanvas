import {inpaintPixels} from './inpaint-core';
export async function localInpaint(image:HTMLCanvasElement,mask:HTMLCanvasElement):Promise<HTMLCanvasElement>{
 const w=image.width,h=image.height, source=image.getContext('2d')!.getImageData(0,0,w,h), selection=mask.getContext('2d')!.getImageData(0,0,w,h);
 const output=document.createElement('canvas');output.width=w;output.height=h;
 // Keep the main thread responsive; transfer processing into an isolated worker.
 const code=`const inpaintPixels=${inpaintPixels.toString()}; onmessage=e=>{try{const {pixels,mask,w,h}=e.data;const out=inpaintPixels(pixels,mask,w,h);postMessage({out},[out.buffer]);}catch(e){postMessage({error:e.message})}}`;
 const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));const worker=new Worker(url);
 try{const out=await new Promise<Uint8ClampedArray>((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(new Error(e.data.error)):resolve(e.data.out);worker.onerror=()=>reject(new Error('离线修复失败，请重试'));worker.postMessage({pixels:source.data,mask:selection.data,w,h},[source.data.buffer,selection.data.buffer]);});output.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(out),w,h),0,0);return output;}finally{worker.terminate();URL.revokeObjectURL(url);}
}
