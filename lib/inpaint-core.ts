/** Boundary-front propagation followed by harmonic relaxation. Masked pixels only. */
export function inpaintPixels(source: Uint8ClampedArray, mask: Uint8ClampedArray, width:number, height:number) {
  const n=width*height, out=new Uint8ClampedArray(source), known=new Uint8Array(n), queued=new Uint8Array(n), queue=new Int32Array(n);
  let count=0, tail=0;
  for(let p=0;p<n;p++){known[p]=mask[p*4]>127?0:1; if(!known[p])count++;}
  if(!count)throw new Error('请先涂抹需要去除的区域');
  if(count===n)throw new Error('请保留一部分未涂抹区域，供修复采样');
  const neighbors=(p:number)=>{const a:number[]=[]; if(p%width)a.push(p-1);if(p%width<width-1)a.push(p+1);if(p>=width)a.push(p-width);if(p<n-width)a.push(p+width);return a;};
  for(let p=0;p<n;p++)if(!known[p]&&neighbors(p).some(q=>known[q])){queue[tail++]=p;queued[p]=1;}
  for(let head=0;head<tail;head++) {const p=queue[head], ns=neighbors(p).filter(q=>known[q]); for(let c=0;c<4;c++)out[p*4+c]=Math.round(ns.reduce((s,q)=>s+out[q*4+c],0)/ns.length);known[p]=1;for(const q of neighbors(p))if(!known[q]&&!queued[q]){queued[q]=1;queue[tail++]=q;}}
  for(let pass=0;pass<48;pass++)for(let i=0;i<tail;i++){const p=queue[pass%2?tail-1-i:i], ns=neighbors(p);for(let c=0;c<4;c++)out[p*4+c]=Math.round(ns.reduce((s,q)=>s+out[q*4+c],0)/ns.length);}
  return out;
}
