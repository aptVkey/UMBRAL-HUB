import {guard} from "@/lib/access-server";
import {listSchema} from "@/lib/reservation";
import {reply,sameOrigin,searchReservations} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Tabela de reservas. É POST para o nome do cliente não ficar no endereço nem nos registos do servidor. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 const parsed=listSchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return reply({error:"Filtros inválidos."},400);
 try{return reply(await searchReservations(g.access,parsed.data))}
 catch(e){console.error("Search reservations",e);return reply({error:"Não foi possível carregar as reservas. Tenta novamente."},503)}
}
