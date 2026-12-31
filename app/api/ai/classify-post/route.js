import { SiteError, responseError, jsonBody, requireUser } from "../../../../lib/sites/server";
import { classifyPostDraft } from "../../../../lib/ai/classifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request){
  if(process.env.FEATURE_AI_AGENT!=="true"){
    return Response.json(
      {error:"Nodemia AI is not enabled on this deployment."},
      {status:404,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}}
    );
  }
  try{
    await requireUser(request,"ai.classify",24,60);
    const body=await jsonBody(request,8*1024);
    const result=await classifyPostDraft({
      caption:body.caption,
      hashtags:body.hashtags,
      audioTitle:body.audioTitle,
      imageAlt:body.imageAlt
    });
    return Response.json(result,{
      headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"}
    });
  }catch(error){
    return responseError(error instanceof SiteError?error:new SiteError("Nodemia AI could not classify this post.",503));
  }
}
