import {guard} from "@/lib/access-server";
import {cancelReservation,getReservation,reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{id:string}>};
export async function GET(request:Request,{params}:Ctx){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 try{const reservation=await getReservation(g.access,(await params).id);return reservation?reply({reservation}):reply({error:"A reserva já não existe."},404)}
 catch(e){console.error("Load reservation",e);return reply({error:"Não foi possível abrir a reserva. Tenta novamente."},503)}
}
/** Cancela a reserva; não a apaga. */
export async function DELETE(request:Request,{params}:Ctx){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","edit");if("response" in g)return g.response;
 const version=Number(new URL(request.url).searchParams.get("version"));if(!Number.isInteger(version)||version<1)return reply({error:"Pedido inválido."},400);
 try{const r=await cancelReservation(g.access,(await params).id,version);return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Cancel reservation",e);return reply({error:"Não foi possível cancelar a reserva. Tenta novamente."},503)}
}
