import {guard} from "@/lib/access-server";
import {dayOverview} from "@/lib/day-server";
import {isDay} from "@/lib/reservation";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Dashboard: ocupação, chegadas, saídas, limpezas e manutenções de um dia. */
export async function GET(request:Request){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 const day=new URL(request.url).searchParams.get("day");if(!isDay(day))return reply({error:"Data inválida."},400);
 try{return reply({overview:await dayOverview(g.access,day)})}
 catch(e){console.error("Load day overview",e);return reply({error:"Não foi possível carregar o dia. Tenta novamente."},503)}
}
