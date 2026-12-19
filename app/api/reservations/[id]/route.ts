import {guard} from "@/lib/access-server";
import {getReservation,reply,sameOrigin,setStatus,statusSchema} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{id:string}>};
export async function GET(request:Request,{params}:Ctx){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 try{const reservation=await getReservation(g.access,(await params).id);return reservation?reply({reservation}):reply({error:"A reserva já não existe."},404)}
 catch(e){console.error("Load reservation",e);return reply({error:"Não foi possível abrir a reserva. Tenta novamente."},503)}
}
/** Muda o estado (confirmar, check-in, check-out, não compareceu, cancelar) de uma paragem ou da reserva inteira. */
export async function PATCH(request:Request,{params}:Ctx){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","edit");if("response" in g)return g.response;
 const parsed=statusSchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return reply({error:"Pedido inválido."},400);
 try{const r=await setStatus(g.access,(await params).id,parsed.data);return r.ok?reply({reservation:r.reservation}):reply({error:r.error},r.status)}
 catch(e){console.error("Change reservation status",e);return reply({error:"Não foi possível mudar o estado. Tenta novamente."},503)}
}
