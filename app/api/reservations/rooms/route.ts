import {guard} from "@/lib/access-server";
import {listRooms,reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 try{return reply({properties:await listRooms(g.access)})}
 catch(e){console.error("Load occupancy rooms",e);return reply({error:"Não foi possível carregar os quartos. Tenta novamente."},503)}
}
