import {guard} from "@/lib/access-server";
import {isDay,nightsBetween,reservationSchema} from "@/lib/reservation";
import {listReservations,reply,sameOrigin,saveReservation} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Reservas entre duas datas, para o mapa e para saber que quartos estão livres. */
export async function GET(request:Request){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 const q=new URL(request.url).searchParams,from=q.get("from"),to=q.get("to");
 if(!isDay(from)||!isDay(to)||nightsBetween(from,to)<1||nightsBetween(from,to)>731)return reply({error:"Datas inválidas."},400);
 try{return reply({reservations:await listReservations(g.access,from,to)})}
 catch(e){console.error("Load reservations",e);return reply({error:"Não foi possível carregar as reservas. Tenta novamente."},503)}
}
/** Cria ou altera uma reserva (e o cliente, quando é novo ou foi corrigido). */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","edit");if("response" in g)return g.response;
 const raw=await request.text();if(raw.length>200000)return reply({error:"A reserva excede o tamanho permitido."},413);
 let input;try{input=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
 const parsed=reservationSchema.safeParse(input);if(!parsed.success)return reply({error:"Revê os campos assinalados.",issues:parsed.error.issues},400);
 try{const r=await saveReservation(g.access,parsed.data);
  return r.ok?reply({reservation:r.reservation},parsed.data.version===0?201:200):reply({error:r.error,duplicate:r.duplicate},r.status)}
 catch(e){console.error("Save reservation",e);return reply({error:"Não foi possível guardar a reserva. Os dados que preencheste continuam aqui; tenta novamente."},503)}
}
