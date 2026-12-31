import {cashInput,DAY} from "@/lib/audit-input";
import {answer,auditGuard,cashboxes,myCounts,saveCash} from "@/lib/audit-server";
import {sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Contagem das caixas. Quem conta nunca recebe o valor esperado. */
export async function GET(request:Request){
 const g=await auditGuard(request,"send");if("response" in g)return g.response;
 const day=DAY.safeParse(new URL(request.url).searchParams.get("day"));if(!day.success)return answer({error:"Escolhe um dia válido."},400);
 try{const [boxes,mine]=await Promise.all([cashboxes(),myCounts(g.access,day.data)]);return answer({cashboxes:boxes,mine})}catch(e){console.error("Load cash",e);return answer({error:"Não foi possível carregar as caixas."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"send");if("response" in g)return g.response;
 const p=cashInput.safeParse(await request.json().catch(()=>null));if(!p.success)return answer({error:"Verifica o dia, a caixa e o valor."},400);
 try{const r=await saveCash(g.access,p.data,g.sendOnly);return r.ok?answer(r):answer({error:r.error},r.status)}catch(e){console.error("Save cash",e);return answer({error:"Não foi possível guardar a contagem. Tenta novamente."},503)}
}
