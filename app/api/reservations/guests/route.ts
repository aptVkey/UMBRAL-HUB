import {guard} from "@/lib/access-server";
import {reply,sameOrigin,searchGuests} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Pesquisa de clientes. É POST para o nome, email ou telefone não ficarem no endereço nem nos registos do servidor. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","edit");if("response" in g)return g.response;
 try{const body=await request.json().catch(()=>null) as {query?:unknown}|null,query=typeof body?.query==="string"?body.query.trim().slice(0,120):"";
  return reply({guests:query.length<2?[]:await searchGuests(g.access,query)})}
 catch(e){console.error("Search guests",e);return reply({error:"Não foi possível pesquisar os clientes. Tenta novamente."},503)}
}
