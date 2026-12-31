import {answer,auditGuard,payoutItems} from "@/lib/audit-server";
export const dynamic="force-dynamic";
/** GET ?id= devolve as reservas de um pagamento da Booking. */
export async function GET(request:Request){
 const g=await auditGuard(request,"view");if("response" in g)return g.response;
 const id=new URL(request.url).searchParams.get("id")||"";if(!id||id.length>120)return answer({error:"Pedido inválido."},400);
 try{return answer({items:await payoutItems(id)})}catch(e){console.error("Load booking payout",e);return answer({error:"Não foi possível carregar as reservas. Tenta novamente."},503)}
}
