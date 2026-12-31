import {slipInput} from "@/lib/audit-input";
import {answer,auditGuard,deleteSlipFile,rereadSlip,saveSlip,sentFiles,slipsToReview,uploadSlip} from "@/lib/audit-server";
import {sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
const idOf=(request:Request)=>(new URL(request.url).searchParams.get("id")||"").slice(0,80);
/** GET devolve os talões que a própria pessoa enviou; com ?review=1 (só Auditoria) os que precisam de confirmação. */
export async function GET(request:Request){
 const review=new URL(request.url).searchParams.get("review")==="1",g=await auditGuard(request,review?"view":"send");if("response" in g)return g.response;
 try{return answer(review?await slipsToReview():await sentFiles(g.access))}catch(e){console.error("Load slips",e);return answer({error:"Não foi possível carregar os talões."},503)}
}
/** Recebe uma fotografia ou PDF e lê os talões. Com ?id= volta a ler uma fotografia já guardada. */
export async function POST(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"send");if("response" in g)return g.response;const id=idOf(request);
 try{const r=id?await rereadSlip(g.access,id,g.sendOnly):await uploadSlip(g.access,request);return r.ok?answer(r,201):answer({error:r.error},r.status)}catch(e){console.error("Upload slip",e);return answer({error:"Não foi possível guardar o talão. Tenta novamente."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"send");if("response" in g)return g.response;
 const p=slipInput.safeParse(await request.json().catch(()=>null));if(!p.success)return answer({error:"Verifica o dia, o terminal e o valor."},400);
 try{const r=await saveSlip(g.access,p.data,g.sendOnly);return r.ok?answer(r):answer({error:r.error},r.status)}catch(e){console.error("Save slip",e);return answer({error:"Não foi possível guardar o talão. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"send");if("response" in g)return g.response;
 try{const r=await deleteSlipFile(g.access,idOf(request),g.sendOnly);return r.ok?answer(r):answer({error:r.error},r.status)}catch(e){console.error("Delete slip",e);return answer({error:"Não foi possível apagar o talão."},503)}
}
