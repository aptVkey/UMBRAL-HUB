import {DAY,dayInput} from "@/lib/audit-input";
import {answer,auditDay,auditGuard,setDay} from "@/lib/audit-server";
import {sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** GET ?day= devolve o dia cruzado; PUT fecha ou (só administradores) reabre o dia. */
export async function GET(request:Request){
 const g=await auditGuard(request,"view");if("response" in g)return g.response;
 const day=DAY.safeParse(new URL(request.url).searchParams.get("day"));if(!day.success)return answer({error:"Escolhe um dia válido."},400);
 try{return answer(await auditDay(g.access,day.data))}catch(e){console.error("Load audit day",e);return answer({error:"Não foi possível carregar o dia. Tenta novamente."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"edit");if("response" in g)return g.response;
 const p=dayInput.safeParse(await request.json().catch(()=>null));if(!p.success)return answer({error:"Pedido inválido."},400);
 try{const r=await setDay(g.access,p.data.day,p.data.close,p.data.reason);return r.ok?answer(r):answer({error:r.error},r.status)}catch(e){console.error("Close audit day",e);return answer({error:"Não foi possível concluir. Tenta novamente."},503)}
}
