import {guard} from "@/lib/access-server";
import {housekeeping,lisbonDay} from "@/lib/ops-server";
import {isDay} from "@/lib/reservation";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Limpezas e estado dos quartos de um dia (?day=AAAA-MM-DD; por omissão, hoje). */
export async function GET(request:Request){
 const g=await guard(request,"operations","view");if("response" in g)return g.response;
 const day=new URL(request.url).searchParams.get("day")||lisbonDay();if(!isDay(day))return reply({error:"Dia inválido."},400);
 try{return reply({data:await housekeeping(g.access,day),canEdit:g.access.areas.operations==="edit"})}
 catch(e){console.error("Load housekeeping",e);return reply({error:"Não foi possível carregar as limpezas. Tenta novamente."},503)}
}
