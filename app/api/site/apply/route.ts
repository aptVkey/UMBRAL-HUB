import {createHash} from "node:crypto";
import {clientIp,sameOrigin} from "@/lib/auth-server";
import {applySchema} from "@/lib/careers";
import {createApplicant,tooManyApplications} from "@/lib/careers-server";
import {boundedForm} from "@/lib/corporate-server";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
/**
 * Formulário de candidatura do website (página de cada vaga ou candidatura espontânea). Multipart com o CV.
 * Antispam como nos Contactos: campo escondido, tempo mínimo a preencher e limite por endereço IP.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"forbidden"},403);
 let form:FormData;try{form=await boundedForm(request)}catch(e){return reply({error:e instanceof Error&&e.message==="BODY_TOO_LARGE"?"too_large":"invalid"},400)}
 const p=applySchema.safeParse({name:form.get("name"),email:form.get("email"),phone:form.get("phone"),message:form.get("message")||"",openingId:form.get("openingId")||"",lang:form.get("lang")||"pt"});
 if(!p.success||form.get("consent")!=="on")return reply({error:"fields",fields:[...new Set([...(p.success?[]:p.error.issues.map(i=>String(i.path[0]))),...(form.get("consent")==="on"?[]:["consent"])])]},400);
 const file=form.get("cv");
 if(!(file instanceof File)||!file.size)return reply({error:"fields",fields:["cv"]},400);
 const age=Date.now()-Number(form.get("t")||0);
 /** Robôs: preenchem o campo escondido ou enviam em menos de 3 s. Responde "ok" para não lhes dar pistas. */
 if(form.get("website")||age<3000||age>86400000)return reply({ok:true});
 const ipHash=createHash("sha256").update(`umbral-careers:${clientIp(request)}`).digest("hex").slice(0,32);
 try{
  if(await tooManyApplications(ipHash))return reply({error:"rate"},429);
  const r=await createApplicant(p.data,file,{source:"site",ipHash});
  if(!r.ok)return reply({error:r.error==="closed"?"closed":r.status===400?"cv":"invalid",message:r.error},r.status);
  return reply({ok:true});
 }catch(e){console.error("Site application",e);return reply({error:"server"},503)}
}
