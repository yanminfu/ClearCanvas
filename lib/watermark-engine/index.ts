export type Provider='local'|'iopaint'|'replicate';
export type Mode='manual'|'auto';
export class EngineError extends Error {constructor(message:string,public status=502){super(message)}}
export function provider():Provider {const p=process.env.ENGINE_PROVIDER||'local';if(!['local','iopaint','replicate'].includes(p))throw new EngineError('ENGINE_PROVIDER 配置无效',503);return p as Provider;}
async function request(url:string,init:RequestInit={}){try{const r=await fetch(url,{...init,signal:AbortSignal.timeout(120000)});if(!r.ok)throw new EngineError(r.status===401||r.status===403?'引擎认证失败，请检查服务端 API Key':`引擎请求失败（${r.status}）`);return r;}catch(e){if(e instanceof EngineError)throw e;throw new EngineError('引擎连接失败或超时，请检查服务地址',504);}}
const dataURI=(b:Buffer)=>`data:image/png;base64,${b.toString('base64')}`;
export async function removeWatermark(imageBuffer:Buffer,maskBuffer:Buffer|undefined,mode:Mode,override?:Provider):Promise<Buffer>{
 const engine=override||provider();if(engine==='local')throw new EngineError('离线修复在浏览器中运行',409);
 if(mode==='auto'){if(!process.env.MASK_DETECTOR_URL)throw new EngineError('当前引擎未配置自动检测，请先涂抹水印区域',422);const detected=await request(process.env.MASK_DETECTOR_URL,{method:'POST',headers:{'Content-Type':'image/png'},body:new Uint8Array(imageBuffer)});maskBuffer=Buffer.from(await detected.arrayBuffer());}
 if(!maskBuffer)throw new EngineError('需要水印区域蒙版',422);
 if(engine==='iopaint'){const url=process.env.IOPAINT_URL;if(!url)throw new EngineError('未配置 IOPAINT_URL',503);const r=await request(`${url.replace(/\/$/,'')}/api/v1/inpaint`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:dataURI(imageBuffer),mask:dataURI(maskBuffer),ldm_steps:20,hd_strategy:'Original',hd_strategy_crop_margin:128,hd_strategy_crop_trigger_size:800,hd_strategy_resize_limit:2048})});return Buffer.from(await r.arrayBuffer());}
 const token=process.env.REPLICATE_API_TOKEN;if(!token)throw new EngineError('未配置 REPLICATE_API_TOKEN',503);
 const headers={'Authorization':`Bearer ${token}`,'Content-Type':'application/json'};
 let job=await (await request('https://api.replicate.com/v1/predictions',{method:'POST',headers,body:JSON.stringify({version:process.env.REPLICATE_MODEL_VERSION||'cdac78a1bec5b23c07fd29692fb70baa513ea403a39e643c48ec5edadb15fe72',input:{image:dataURI(imageBuffer),mask:dataURI(maskBuffer)}})})).json();
 const end=Date.now()+120000;
 while(['starting','processing'].includes(job.status)){if(Date.now()>end)throw new EngineError('模型运行超时，请稍后重试',504);await new Promise(r=>setTimeout(r,1500));if(typeof job.id!=='string'||!/^[a-z0-9]+$/.test(job.id))throw new EngineError('引擎返回了无效任务 ID');job=await(await request(`https://api.replicate.com/v1/predictions/${job.id}`,{headers})).json();}
 if(job.status!=='succeeded')throw new EngineError('模型处理失败，请重试');const output=Array.isArray(job.output)?job.output[0]:job.output;
 if(typeof output!=='string')throw new EngineError('模型未返回图片');const u=new URL(output);if(u.protocol!=='https:'||!(u.hostname==='replicate.delivery'||u.hostname.endsWith('.replicate.delivery')))throw new EngineError('模型返回的下载地址无效');return Buffer.from(await(await request(output)).arrayBuffer());
}
