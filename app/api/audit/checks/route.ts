import {checksInput} from "@/lib/audit-input";
import {answer,auditGuard,setChecks,setNote,setPayout} from "@/lib/audit-server";
import {sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Confirmar pagamentos vistos no banco (movimentos ou um pagamento da Booking) e justificar diferenças. */
export async function POST(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"edit");if("response" in g)return g.response;
 const p=checksInput.safeParse(await request.json().catch(()=>null));if(!p.success)return answer({error:"Pedido inválido."},400);
 const d=p.data;if(d.kind==="note"&&d.note&&d.note.length<4)return answer({error:"Escreve uma justificação."},400);
 try{const r=d.kind==="moves"?await setChecks(g.access,d.ids,d.on):d.kind==="payout"?await setPayout(g.access,d.id,d.on):await setNote(g.access,d.key,d.note);return r.ok?answer(r):answer({error:r.error},r.status)}
 catch(e){console.error("Audit check",e);return answer({error:"Não foi possível guardar. Tenta novamente."},503)}
}
