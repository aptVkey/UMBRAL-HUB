import {guard} from "@/lib/access-server";
import {maintenance} from "@/lib/ops-server";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Manutenções em aberto (?show=open) ou resolvidas nos últimos 90 dias (?show=done). */
export async function GET(request:Request){
 const g=await guard(request,"operations","view");if("response" in g)return g.response;
 const show=new URL(request.url).searchParams.get("show")==="done"?"done":"open";
 try{return reply({data:await maintenance(g.access,show),canEdit:g.access.areas.operations==="edit"})}
 catch(e){console.error("Load maintenance",e);return reply({error:"Não foi possível carregar as manutenções. Tenta novamente."},503)}
}
