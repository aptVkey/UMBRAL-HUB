import {guard} from "@/lib/access-server";
import {isDay,nightsBetween} from "@/lib/reservation";
import {reply} from "@/lib/reservation-server";
import {reservationReport} from "@/lib/report-server";
import {MAX_REPORT_DAYS} from "@/lib/report";
export const dynamic="force-dynamic";
/** Dados e reporting: ?from=&to= (dias incluídos; sem datas é desde sempre) e ?property= para um só alojamento. */
export async function GET(request:Request){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 const p=new URL(request.url).searchParams,from=p.get("from")||"",to=p.get("to")||"",propertyId=(p.get("property")||"").slice(0,80);
 if(!(from===""&&to==="")&&!(isDay(from)&&isDay(to)&&from<=to&&nightsBetween(from,to)<MAX_REPORT_DAYS))return reply({error:"Período inválido."},400);
 try{return reply({report:await reservationReport(g.access,{from,to,propertyId})})}
 catch(e){console.error("Reservation report",e);return reply({error:"Não foi possível carregar os dados. Tenta novamente."},503)}
}
