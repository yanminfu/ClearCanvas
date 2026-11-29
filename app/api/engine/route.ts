import {provider} from '@/lib/watermark-engine';
export const dynamic='force-dynamic';
export async function GET(){try{return Response.json({provider:provider(),auto:!!process.env.MASK_DETECTOR_URL});}catch{return Response.json({provider:'local',auto:false});}}
