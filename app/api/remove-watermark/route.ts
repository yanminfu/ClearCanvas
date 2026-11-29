import {EngineError,removeWatermark,type Provider} from '@/lib/watermark-engine';
export const runtime='nodejs';export const maxDuration=300;
function pngSize(b:Buffer){if(b.length<24||b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new EngineError('请提交有效的 PNG 图像',400);return [b.readUInt32BE(16),b.readUInt32BE(20)];}
export async function POST(req:Request){try{
 if(Number(req.headers.get('content-length'))>50*1024*1024)throw new EngineError('请求超过 50 MB 限制',413);
 const form=await req.formData(),image=form.get('image'),mask=form.get('mask'),mode=form.get('mode'),p=form.get('provider');
 if(!(image instanceof File)||image.size>25*1024*1024)throw new EngineError('图片无效或超过 25 MB',400);
 if(mode!=='manual'&&mode!=='auto')throw new EngineError('处理模式无效',400);
 if(p&&!['local','iopaint','replicate'].includes(String(p)))throw new EngineError('引擎类型无效',400);
 const ib=Buffer.from(await image.arrayBuffer()),[w,h]=pngSize(ib);if(!w||!h||w*h>20000000)throw new EngineError('图片不得超过 2000 万像素',413);
 let mb:Buffer|undefined;if(mask instanceof File){if(mask.size>25*1024*1024)throw new EngineError('蒙版过大',413);mb=Buffer.from(await mask.arrayBuffer());const [mw,mh]=pngSize(mb);if(mw!==w||mh!==h)throw new EngineError('蒙版尺寸与原图不一致',400);}
 const out=await removeWatermark(ib,mb,mode,p as Provider|undefined),[ow,oh]=pngSize(out);if(ow!==w||oh!==h)throw new EngineError('引擎改变了图片尺寸，已拒绝导出。请调整引擎设置');
 return new Response(new Uint8Array(out),{headers:{'Content-Type':'image/png','Cache-Control':'no-store'}});
 }catch(e){return Response.json({error:e instanceof Error?e.message:'处理失败'},{status:e instanceof EngineError?e.status:500});}}
